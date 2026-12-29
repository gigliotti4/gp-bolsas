"use server";

import { and, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { articulos, clientes, maquinas, ordenesTrabajo, otBobinas, otEtapas, otArchivos, otImagenes, presupuestoEventos, presupuestoItems, presupuestos, remitos } from "@/db/schema";
import { presupuestoAlAlcance } from "@/lib/permisos";
import { ETIQUETA_ESTADO_PRESUPUESTO, generaOt, type EstadoPresupuesto } from "@/lib/presupuesto-estados";
import { numeroClienteIpn, numeroClienteTexto, numeroParaClienteNuevo, parsearCodigoArticulo } from "@/lib/articulos-ipn";
import { descripcionSugerida } from "@/lib/nota-venta";
import { codigosDeDiseno, numerosDeCliente } from "@/lib/articulos";
import { requerirPermiso } from "@/lib/auth";
import { ordenesConRemito } from "@/lib/comprobantes";
import { parsearRemito } from "@/lib/facturacion";
import { esViolacionUnica } from "@/lib/db-errores";
import { validarImagen } from "@/lib/imagen-ot";
import { mimeDeContenido, validarArchivoOt } from "@/lib/archivo-ot";
import { calcularOt } from "@/lib/ot/calculo";
import { aplicarAccion, diferenciaEtapas, etapasNuevas, ordenDeSector, transicionesOtAdmin } from "@/lib/ot/etapas";
import { ordenSchema, transporteSchema } from "@/lib/ot/input";
import { planTramos } from "@/lib/ot/tramos";
import { guardarPlanTramos, tramoAbierto } from "@/lib/tramos-datos";
import { prefijoMes, ultimoNumero, siguienteNumero } from "@/lib/ot/numero";
import { ESTADOS_OT, ESTADOS_OT_EDITABLES, ETIQUETA_ESTADO_OT, ETIQUETA_SECTOR, type EstadoOt } from "@/lib/ot/opciones";
import { cambiosOt, diferencias, resumenEdicion } from "@/lib/historial";
import { registrarHistorial } from "@/lib/historial-datos";
import { cargaPorBobinas, usaBobinas } from "@/lib/ot/bobinas";
import { elegirMaquinaAsignada, maquinaAlPasarAProduccion, type MaquinaMinima } from "@/lib/maquinas";

export type GuardarOrdenState = { error?: string } | undefined;

export async function guardarOrden(_prev: GuardarOrdenState, formData: FormData): Promise<GuardarOrdenState> {
  const usuario = await requerirPermiso("ordenes.editar");

  let crudo: unknown;
  try {
    crudo = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "No se pudo leer la orden. Recargá la página e intentá de nuevo." };
  }
  const r = ordenSchema.safeParse(crudo);
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Datos inválidos." };
  const p = r.data;
  // Se produce por bobinas: sin los metros por bobina la planta no sabe cuantas son.
  if (!usaBobinas(p.datos)) return { error: "Cargá los metros por bobina (en Extrusión): la planta trabaja bobina por bobina." };

  const idEditado = formData.get("ordenId");
  const [cliente] = await db.select({ id: clientes.id, activo: clientes.activo }).from(clientes).where(eq(clientes.id, p.clienteId)).limit(1);
  if (!cliente) return { error: "El cliente elegido no existe." };
  if (!cliente.activo) {
    // Una OT de un cliente que despues se desactivo se puede seguir editando sin cambiarle el cliente.
    const [previa] =
      idEditado !== null && Number.isInteger(Number(idEditado))
        ? await db.select({ clienteId: ordenesTrabajo.clienteId }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, Number(idEditado))).limit(1)
        : [];
    if (previa?.clienteId !== p.clienteId) return { error: "El cliente elegido está inactivo." };
  }

  // El vinculo con el presupuesto es informativo: si no cierra (otro presupuesto, rechazado
  // o fuera del alcance del usuario), se guarda sin vinculo. Un borrador o un enviado pasan a
  // aceptado al crear la OT: generarla es la aceptacion del cliente (`generaOt`).
  // Sin item no hay vinculo: el presupuesto se valida a traves de su item.
  let presupuestoId = p.presupuestoItemId === null ? null : p.presupuestoId;
  let presupuestoItemId = p.presupuestoItemId;
  let estadoPresupuesto: EstadoPresupuesto | null = null;
  let codigoDelItem: string | null = null;
  if (presupuestoItemId !== null) {
    const [item] = await db
      .select({
        presupuestoId: presupuestoItems.presupuestoId,
        estado: presupuestos.estado,
        vendedorId: presupuestos.vendedorId,
        codigoInterno: presupuestoItems.codigoInterno,
      })
      .from(presupuestoItems)
      .innerJoin(presupuestos, eq(presupuestoItems.presupuestoId, presupuestos.id))
      .where(eq(presupuestoItems.id, presupuestoItemId))
      .limit(1);
    if (
      !item ||
      (presupuestoId !== null && item.presupuestoId !== presupuestoId) ||
      !generaOt(item.estado) ||
      !presupuestoAlAlcance(usuario, item.vendedorId)
    ) {
      presupuestoId = null;
      presupuestoItemId = null;
    } else {
      presupuestoId = item.presupuestoId;
      estadoPresupuesto = item.estado;
      codigoDelItem = item.codigoInterno;
    }
  }

  const calculo = calcularOt(p.datos);
  const cabecera = {
    clienteId: p.clienteId,
    oc: p.oc === "" ? null : p.oc,
    trabajo: p.trabajo,
    codigoInterno: p.codigoInterno === "" ? null : p.codigoInterno,
    fechaEntrega: p.fechaEntrega,
    calculo,
  };

  if (idEditado !== null) {
    const id = Number(idEditado);
    if (!Number.isInteger(id)) return { error: "Orden inválida." };
    const [actual] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id)).limit(1);
    if (!actual) return { error: "La orden no existe." };
    if (!ESTADOS_OT_EDITABLES.includes(actual.estado)) {
      return { error: "Una orden terminada o cancelada no se puede editar." };
    }
    // La etiqueta de transporte se carga aparte: no se pierde al editar la OT.
    const datosNuevos = { ...p.datos, transporte: p.datos.transporte ?? actual.datos.transporte };
    const nombres = new Map(
      (
        await db
          .select({ id: clientes.id, razonSocial: clientes.razonSocial })
          .from(clientes)
          .where(inArray(clientes.id, [actual.clienteId, p.clienteId]))
      ).map((c) => [c.id, c.razonSocial]),
    );
    const cambiosPara = (codigoInterno: string | null) =>
      cambiosOt(
        {
          cliente: nombres.get(actual.clienteId) ?? "—",
          oc: actual.oc,
          trabajo: actual.trabajo,
          codigoInterno: actual.codigoInterno,
          fechaEntrega: actual.fechaEntrega,
          datos: actual.datos,
        },
        {
          cliente: nombres.get(p.clienteId) ?? "—",
          oc: cabecera.oc,
          trabajo: cabecera.trabajo,
          codigoInterno,
          fechaEntrega: cabecera.fechaEntrega,
          datos: datosNuevos,
        },
      );
    const guardada = await db.transaction(async (tx) => {
      const cod = await codigoConNumeroDeCliente(tx, p.clienteId, cabecera.codigoInterno);
      const cambios = cambiosPara(cod.codigo);
      // Si la OT cambio de estado mientras se editaba (p. ej. se termino), no se pisa.
      const filas = await tx
        .update(ordenesTrabajo)
        .set({ ...cabecera, codigoInterno: cod.codigo, datos: datosNuevos, actualizadoEn: new Date() })
        .where(and(eq(ordenesTrabajo.id, id), eq(ordenesTrabajo.estado, actual.estado)))
        .returning({ id: ordenesTrabajo.id });
      if (filas.length === 0) return false;
      const articulo = await articuloDeLaOt(tx, {
        codigo: cod.codigo,
        clienteId: p.clienteId,
        presupuestoItemId: actual.presupuestoItemId,
        trabajo: cabecera.trabajo,
      });
      let etapas = "";
      // Si ya esta en produccion, las etapas pendientes se ajustan a los datos nuevos.
      if (actual.estado === "en_produccion") {
        const existentes = await tx
          .select({ id: otEtapas.id, sector: otEtapas.sector, estado: otEtapas.estado, orden: otEtapas.orden })
          .from(otEtapas)
          .where(eq(otEtapas.ordenId, id));
        const dif = diferenciaEtapas(existentes, p.datos);
        // Las etapas viejas se numeraban 1, 2, 3 seguidas: se pasan a la posicion fija del sector.
        for (const e of existentes) {
          if (e.orden !== ordenDeSector(e.sector)) await tx.update(otEtapas).set({ orden: ordenDeSector(e.sector) }).where(eq(otEtapas.id, e.id));
        }
        if (dif.crear.length > 0) await tx.insert(otEtapas).values(dif.crear.map((e) => ({ ...e, ordenId: id })));
        for (const sector of dif.borrar) {
          await tx.delete(otEtapas).where(and(eq(otEtapas.ordenId, id), eq(otEtapas.sector, sector), eq(otEtapas.estado, "pendiente")));
        }
        const partes = [
          dif.crear.length > 0 ? `agregó ${dif.crear.map((e) => ETIQUETA_SECTOR[e.sector]).join(", ")}` : "",
          dif.borrar.length > 0 ? `quitó ${dif.borrar.map((x) => ETIQUETA_SECTOR[x]).join(", ")}` : "",
        ].filter(Boolean);
        if (partes.length > 0) etapas = `; etapas: ${partes.join(" y ")}`;
        // Si se quitaron las que faltaban y quedo todo terminado, la OT se cierra.
        const quedan = await tx.select({ estado: otEtapas.estado }).from(otEtapas).where(eq(otEtapas.ordenId, id));
        if (quedan.length > 0 && quedan.every((e) => e.estado === "terminada")) {
          await tx.update(ordenesTrabajo).set({ estado: "terminada", estadoAdmin: null }).where(eq(ordenesTrabajo.id, id));
          etapas += "; la OT pasó a Terminada";
        }
      }
      await registrarHistorial(tx, {
        entidad: "ot",
        entidadId: id,
        accion: "editar",
        usuarioId: usuario.id,
        resumen:
          resumenEdicion(`la OT ${actual.numero}`, cambios) + etapas + numeroAsignadoTexto(cod.numeroAsignado) + articuloNuevoTexto(articulo),
        cambios,
      });
      return true;
    });
    if (!guardada) return { error: "La orden cambió de estado mientras la editabas. Recargá la página y revisá los cambios." };
    revalidatePath("/ordenes");
    revalidatePath(`/ordenes/${id}`);
    revalidatePath("/produccion");
    if (actual.presupuestoId !== null) revalidatePath(`/presupuestos/${actual.presupuestoId}`);
    redirect(`/ordenes/${id}`);
  }

  const prefijo = prefijoMes(new Date());
  let nuevoId: number | null = null;
  for (let intento = 0; intento < 4 && nuevoId === null; intento++) {
    try {
      nuevoId = await db.transaction(async (tx) => {
        const cod = await codigoConNumeroDeCliente(tx, p.clienteId, cabecera.codigoInterno);
        // El mayor se busca por numero, no por texto ("2026-12-1000" va despues de "2026-12-999").
        const delMes = await tx
          .select({ numero: ordenesTrabajo.numero })
          .from(ordenesTrabajo)
          .where(like(ordenesTrabajo.numero, `${prefijo}-%`));
        const [fila] = await tx
          .insert(ordenesTrabajo)
          .values({
            ...cabecera,
            codigoInterno: cod.codigo,
            numero: siguienteNumero(prefijo, ultimoNumero(delMes.map((x) => x.numero))),
            presupuestoId,
            presupuestoItemId,
            creadoPor: usuario.id,
            datos: p.datos,
          })
          .returning({ id: ordenesTrabajo.id, numero: ordenesTrabajo.numero });
        const articulo = await articuloDeLaOt(tx, { codigo: cod.codigo, clienteId: p.clienteId, presupuestoItemId, trabajo: cabecera.trabajo });
        await registrarHistorial(tx, {
          entidad: "ot",
          entidadId: fila.id,
          accion: "crear",
          usuarioId: usuario.id,
          resumen:
            `Creó la OT ${fila.numero}: ${cabecera.trabajo}` +
            (presupuestoId !== null ? " (desde un presupuesto)" : "") +
            numeroAsignadoTexto(cod.numeroAsignado) +
            articuloNuevoTexto(articulo),
        });
        if (presupuestoId !== null && presupuestoItemId !== null && estadoPresupuesto !== null) {
          await aceptarAlGenerarOt(tx, { presupuestoId, estado: estadoPresupuesto, ot: fila.numero, usuarioId: usuario.id });
          // El item del presupuesto se queda con el codigo de la OT si no tenia (la nota de venta lo reusa).
          if (cod.codigo !== null && !codigoDelItem?.trim()) {
            await tx
              .update(presupuestoItems)
              .set({ codigoInterno: cod.codigo })
              .where(and(eq(presupuestoItems.id, presupuestoItemId), or(isNull(presupuestoItems.codigoInterno), eq(presupuestoItems.codigoInterno, ""))));
          }
        }
        return fila.id;
      });
    } catch (e) {
      if (e instanceof PresupuestoCambiado) {
        return { error: "El presupuesto cambió de estado mientras armabas la OT. Recargá la página y revisalo." };
      }
      // Dos altas a la vez pueden pedir el mismo numero: se reintenta.
      if (!esViolacionUnica(e) || intento === 3) throw e;
    }
  }

  revalidatePath("/ordenes");
  if (presupuestoId !== null) {
    revalidatePath(`/presupuestos/${presupuestoId}`);
    revalidatePath("/presupuestos");
  }
  redirect(`/ordenes/${nuevoId}`);
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

class PresupuestoCambiado extends Error {}

/**
 * Un codigo de diseno nuevo ("NNN-Apodo-NN") que todavia no esta en el catalogo se da de alta como articulo,
 * pendiente de cargar en iPN (`articulos.pendiente_ipn`). La descripcion es la del item del presupuesto,
 * como en la nota de venta; sin item, el trabajo de la OT. Devuelve el codigo si lo creo.
 */
async function articuloDeLaOt(
  tx: Tx,
  { codigo, clienteId, presupuestoItemId, trabajo }: { codigo: string | null; clienteId: number; presupuestoItemId: number | null; trabajo: string },
): Promise<string | null> {
  if (codigo === null || (parsearCodigoArticulo(codigo)?.diseno ?? null) === null) return null;
  const [item] =
    presupuestoItemId !== null
      ? await tx
          .select({ descripcion: presupuestoItems.descripcion, entrada: presupuestoItems.entrada })
          .from(presupuestoItems)
          .where(eq(presupuestoItems.id, presupuestoItemId))
          .limit(1)
      : [];
  const descripcion = (item ? descripcionSugerida(item.entrada, item.descripcion) : "").trim() || trabajo;
  const creados = await tx
    .insert(articulos)
    .values({ codigo, descripcion, clienteId, pendienteIpn: true })
    .onConflictDoNothing({ target: articulos.codigo })
    .returning({ id: articulos.id });
  return creados.length > 0 ? codigo : null;
}

const articuloNuevoTexto = (codigo: string | null) => (codigo === null ? "" : `; creó el artículo ${codigo} (falta darlo de alta en iPN)`);

/**
 * Generar la OT es la aceptacion del cliente (como emitir la nota de venta): un presupuesto en borrador o
 * enviado pasa a aceptado, con el evento en el seguimiento y el historial. Si cambio de estado mientras
 * tanto, no se pisa (`PresupuestoCambiado`).
 */
async function aceptarAlGenerarOt(
  tx: Tx,
  { presupuestoId, estado, ot, usuarioId }: { presupuestoId: number; estado: EstadoPresupuesto; ot: string; usuarioId: number },
): Promise<void> {
  if (estado === "aceptado") return;
  const ahora = new Date();
  const filas = await tx
    .update(presupuestos)
    .set({ estado: "aceptado", estadoEn: ahora, actualizadoEn: ahora })
    .where(and(eq(presupuestos.id, presupuestoId), eq(presupuestos.estado, estado)))
    .returning({ id: presupuestos.id });
  if (filas.length === 0) throw new PresupuestoCambiado();
  await tx.insert(presupuestoEventos).values({
    presupuestoId,
    tipo: "estado",
    de: estado,
    a: "aceptado",
    nota: `OT ${ot}`,
    usuarioId,
    creadoEn: ahora,
  });
  await registrarHistorial(tx, {
    entidad: "presupuesto",
    entidadId: presupuestoId,
    accion: "estado",
    usuarioId,
    resumen: `Cambió el estado de ${ETIQUETA_ESTADO_PRESUPUESTO[estado]} a ${ETIQUETA_ESTADO_PRESUPUESTO.aceptado}: OT ${ot}`,
    creadoEn: ahora,
  });
}

/**
 * Si el cliente no tiene numero de iPN y el codigo es uno de diseno ("700-Lucas-01", el que propone el
 * editor), le asigna ese numero, o el siguiente si otro cliente lo tomo mientras tanto (y el codigo se
 * reescribe). Usa el mismo lock que la nota de venta para no dar dos veces el mismo numero.
 */
async function codigoConNumeroDeCliente(
  tx: Tx,
  clienteId: number,
  codigo: string | null,
): Promise<{ codigo: string | null; numeroAsignado: number | null }> {
  const sinCambio = { codigo, numeroAsignado: null };
  if (codigo === null) return sinCambio;
  const numeroActual = async () =>
    numeroClienteIpn((await tx.select({ codigo: clientes.codigo }).from(clientes).where(eq(clientes.id, clienteId)).limit(1))[0]?.codigo);
  if ((await numeroActual()) !== null) return sinCambio;
  await tx.execute(sql`select pg_advisory_xact_lock(7301)`);
  if ((await numeroActual()) !== null) return sinCambio;
  const { tomados, siguiente } = await numerosDeCliente(tx, (await codigosDeDiseno(tx)).usados);
  const r = numeroParaClienteNuevo(codigo, tomados, siguiente);
  if (!r) return sinCambio;
  await tx.update(clientes).set({ codigo: numeroClienteTexto(r.numero) }).where(eq(clientes.id, clienteId));
  return { codigo: r.codigo, numeroAsignado: r.numero };
}

const numeroAsignadoTexto = (n: number | null) => (n === null ? "" : `; el cliente quedó con el número ${numeroClienteTexto(n)}`);

export type ProduccionState = { error?: string } | undefined;

/**
 * Pasa una OT pendiente a produccion: crea las etapas que le corresponden
 * (extrusion y, si aplican, impresion y confeccion) y cambia el estado.
 */
export async function pasarAProduccion(_prev: ProduccionState, formData: FormData): Promise<ProduccionState> {
  const usuario = await requerirPermiso("ordenes.editar");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { error: "Orden inválida." };
  const [o] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id)).limit(1);
  if (!o) return { error: "La orden no existe." };
  if (o.estado !== "pendiente") return { error: "Solo una orden pendiente puede pasar a producción." };
  if (!usaBobinas(o.datos)) return { error: "Faltan los metros por bobina: editá la OT y cargalos antes de pasarla a producción." };
  const [ya] = await db.select({ id: otEtapas.id }).from(otEtapas).where(eq(otEtapas.ordenId, id)).limit(1);
  if (ya) return { error: "La orden ya tiene etapas de producción." };

  const ahora = new Date();
  const ok = await db.transaction(async (tx) => {
    const filas = await tx
      .update(ordenesTrabajo)
      .set({ estado: "en_produccion", actualizadoEn: ahora })
      .where(and(eq(ordenesTrabajo.id, id), eq(ordenesTrabajo.estado, "pendiente")))
      .returning({ id: ordenesTrabajo.id });
    if (filas.length === 0) return false;
    const nuevas = etapasNuevas(o.datos);
    // La extrusion arranca asignada a la extrusora que pide la OT; el resto se asigna despues.
    const extrusora = maquinaAlPasarAProduccion(await listaMaquinas(), o.datos.extrusion.maquina);
    await tx
      .insert(otEtapas)
      .values(nuevas.map((e) => ({ ...e, ordenId: id, maquinaId: e.sector === "extrusion" ? extrusora : null })));
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: id,
      accion: "produccion",
      usuarioId: usuario.id,
      resumen: `Pasó la OT a producción (${nuevas.map((e) => ETIQUETA_SECTOR[e.sector]).join(", ")})`,
      creadoEn: ahora,
    });
    return true;
  });
  if (!ok) return { error: "La orden cambió de estado mientras tanto. Recargá la página." };

  revalidatePath("/ordenes");
  revalidatePath(`/ordenes/${id}`);
  revalidatePath("/produccion");
  if (o.presupuestoId !== null) revalidatePath(`/presupuestos/${o.presupuestoId}`);
  return undefined;
}

/** Cancelar / reabrir / volver a pendiente, solo por las transiciones del admin. */
export async function cambiarEstadoOrden(formData: FormData) {
  const usuario = await requerirPermiso("ordenes.editar");
  const id = Number(formData.get("id"));
  const estado = String(formData.get("estado"));
  if (!Number.isInteger(id)) return;
  if (!(ESTADOS_OT as readonly string[]).includes(estado)) return;
  const [actual] = await db.select({ estado: ordenesTrabajo.estado, datos: ordenesTrabajo.datos }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id)).limit(1);
  if (!actual) return;
  const etapas = await db.select().from(otEtapas).where(eq(otEtapas.ordenId, id));
  if (!transicionesOtAdmin(actual.estado, etapas).includes(estado as EstadoOt)) return;
  const ahora = new Date();
  const fila = await db.transaction(async (tx) => {
    const [f] = await tx
      .update(ordenesTrabajo)
      .set({ estado: estado as EstadoOt, actualizadoEn: ahora, ...(estado === "terminada" ? { estadoAdmin: null } : {}) })
      .where(and(eq(ordenesTrabajo.id, id), eq(ordenesTrabajo.estado, actual.estado)))
      .returning({ presupuestoId: ordenesTrabajo.presupuestoId });
    if (f) {
      // Al cancelar se pausan las etapas en curso: si no, el reloj sigue corriendo mientras esta cancelada.
      const pausadas: string[] = [];
      if (estado === "cancelada") {
        for (const e of etapas.filter((x) => x.estado === "en_curso")) {
          const r = aplicarAccion(e, "pausar", ahora);
          if (!r.ok) continue;
          const [ok] = await tx
            .update(otEtapas)
            .set({ ...r.cambios, actualizadoEn: ahora })
            .where(and(eq(otEtapas.id, e.id), eq(otEtapas.estado, "en_curso")))
            .returning({ id: otEtapas.id });
          if (!ok) continue;
          // El tramo abierto se cierra como parada con lo de sus bobinas (se leen con la etapa ya bloqueada);
          // si se carga a mano queda sin carga: lo producido lo carga el sector al retomar.
          const abierto = await tramoAbierto(tx, e.id);
          const bobinas = await tx.select().from(otBobinas).where(eq(otBobinas.ordenId, id));
          const p = cargaPorBobinas({ datos: actual.datos, bobinas, sector: e.sector, tramoAbiertoId: abierto?.id ?? null, unidadEtapa: e.unidadProducido });
          const hecho = p && p.cantidad > 0 ? p : null;
          const plan = planTramos({ accion: "pausar", ahora, abierto, etapa: e });
          if (plan.cerrar) {
            await guardarPlanTramos(tx, e.id, {
              cerrar: { ...plan.cerrar, producido: hecho?.producido ?? null, unidad: hecho?.unidad ?? null, nota: "Se canceló la OT" },
            });
          }
          if (hecho) {
            await tx
              .update(otEtapas)
              .set({ producido: sql`coalesce(${otEtapas.producido}, 0) + ${hecho.producido}`, unidadProducido: hecho.unidad })
              .where(eq(otEtapas.id, e.id));
          }
          pausadas.push(`${ETIQUETA_SECTOR[e.sector]}${hecho ? `, ${hecho.cantidad} ${hecho.cantidad === 1 ? "bobina" : "bobinas"} en el tramo` : ""}`);
        }
      }
      await registrarHistorial(tx, {
        entidad: "ot",
        entidadId: id,
        accion: "estado",
        usuarioId: usuario.id,
        resumen:
          `Cambió el estado de ${ETIQUETA_ESTADO_OT[actual.estado]} a ${ETIQUETA_ESTADO_OT[estado as EstadoOt]}` +
          (pausadas.length > 0 ? ` (pausó ${pausadas.join("; ")})` : ""),
        creadoEn: ahora,
      });
    }
    return f;
  });
  revalidatePath("/ordenes");
  revalidatePath(`/ordenes/${id}`);
  revalidatePath("/produccion");
  if (fila?.presupuestoId) revalidatePath(`/presupuestos/${fila.presupuestoId}`);
}

export type TransporteState = { error?: string; ok?: boolean } | undefined;

/** Guarda los datos de la etiqueta de transporte dentro de la OT (datos.transporte). */
export async function guardarTransporteOrden(_prev: TransporteState, formData: FormData): Promise<TransporteState> {
  const usuario = await requerirPermiso("ordenes.editar");
  const id = Number(formData.get("ordenId"));
  if (!Number.isInteger(id)) return { error: "Orden inválida." };
  const t = (k: string) => String(formData.get(k) ?? "");
  const r = transporteSchema.safeParse({
    remitente: { nombre: t("remNombre"), dni: t("remDni"), localidad: t("remLocalidad"), telefono: t("remTelefono") },
    destinatario: {
      nombre: t("destNombre"),
      dni: t("destDni"),
      direccion: t("destDireccion"),
      localidad: t("destLocalidad"),
      codigoPostal: t("destCodigoPostal"),
      telefono: t("destTelefono"),
    },
    bultos: t("bultos"),
    observaciones: t("observaciones"),
  });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Datos inválidos." };

  const [actual] = await db.select({ datos: ordenesTrabajo.datos }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id)).limit(1);
  if (!actual) return { error: "La orden no existe." };
  const cambios = diferencias(actual.datos.transporte ?? {}, r.data, { prefijo: "Transporte" });
  await db.transaction(async (tx) => {
    await tx
      .update(ordenesTrabajo)
      // Solo se reemplaza la clave transporte en la base: si alguien edito la OT a la vez, no se pisan sus datos.
      .set({ datos: sql`jsonb_set(${ordenesTrabajo.datos}, '{transporte}', ${JSON.stringify(r.data)}::jsonb)`, actualizadoEn: new Date() })
      .where(eq(ordenesTrabajo.id, id));
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: id,
      accion: "transporte",
      usuarioId: usuario.id,
      resumen: resumenEdicion("la etiqueta de transporte", cambios),
      cambios,
    });
  });
  revalidatePath(`/ordenes/${id}`);
  revalidatePath(`/ordenes/${id}/etiqueta`);
  return { ok: true };
}

// --- Remitos (registro de entregas) ----------------------------------------------

export type RemitoState = { error?: string; ok?: string } | undefined;

/** Registra un remito ya hecho (en iPN o a mano) contra la OT. Admite entregas parciales. */
export async function registrarRemito(_prev: RemitoState, formData: FormData): Promise<RemitoState> {
  const usuario = await requerirPermiso("facturacion");
  const ordenId = Number(formData.get("ordenId"));
  if (!Number.isInteger(ordenId)) return { error: "Orden inválida." };
  const crudo: Record<string, string> = {};
  for (const k of ["numero", "fecha", "cantidad", "kg", "bultos", "transporte", "observaciones"]) crudo[k] = String(formData.get(k) ?? "");
  const r = parsearRemito(crudo);
  if (!r.ok) return { error: r.error };
  const d = r.datos;

  const [o] = await db
    .select({ estado: ordenesTrabajo.estado, clienteId: ordenesTrabajo.clienteId })
    .from(ordenesTrabajo)
    .where(eq(ordenesTrabajo.id, ordenId))
    .limit(1);
  if (!o) return { error: "La orden no existe." };
  if (o.estado === "cancelada") return { error: "La orden está cancelada." };

  const repetidas = await ordenesConRemito(d.numero, ordenId);
  await db.transaction(async (tx) => {
    await tx.insert(remitos).values({
      ordenId,
      clienteId: o.clienteId,
      numero: d.numero,
      fecha: d.fecha,
      cantidad: d.cantidad,
      kg: d.kg,
      bultos: d.bultos,
      transporte: d.transporte === "" ? null : d.transporte,
      observaciones: d.observaciones === "" ? null : d.observaciones,
      creadoPor: usuario.id,
    });
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: ordenId,
      accion: "remito",
      usuarioId: usuario.id,
      resumen: `Registró el remito ${d.numero}`,
    });
  });
  revalidatePath("/ordenes");
  revalidatePath(`/ordenes/${ordenId}`);
  return {
    ok:
      repetidas.length > 0
        ? `Remito ${d.numero} registrado. Ojo: ya había un remito con ese número en la OT ${repetidas.join(", ")}.`
        : `Remito ${d.numero} registrado.`,
  };
}

export async function eliminarRemito(formData: FormData) {
  const usuario = await requerirPermiso("facturacion");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [r] = await db.select({ ordenId: remitos.ordenId, numero: remitos.numero }).from(remitos).where(eq(remitos.id, id)).limit(1);
  if (!r) return;
  await db.transaction(async (tx) => {
    await tx.delete(remitos).where(eq(remitos.id, id));
    await registrarHistorial(tx, { entidad: "ot", entidadId: r.ordenId, accion: "remito", usuarioId: usuario.id, resumen: `Eliminó el remito ${r.numero}` });
  });
  revalidatePath("/ordenes");
  revalidatePath(`/ordenes/${r.ordenId}`);
}

// --- Muestra de la bolsa (foto o boceto con el logo) ---

export type ImagenState = { error?: string; ok?: string } | undefined;

/** Sube o reemplaza la imagen de la OT. Una sola por orden. */
export async function subirImagenOrden(_prev: ImagenState, formData: FormData): Promise<ImagenState> {
  const usuario = await requerirPermiso("ordenes.editar");
  const ordenId = Number(formData.get("ordenId"));
  if (!Number.isInteger(ordenId)) return { error: "Orden inválida." };
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File)) return { error: "Elegí una imagen." };
  const invalido = validarImagen(archivo);
  if (invalido) return { error: invalido };

  const [o] = await db.select({ id: ordenesTrabajo.id }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, ordenId)).limit(1);
  if (!o) return { error: "La orden no existe." };

  const datos = Buffer.from(await archivo.arrayBuffer()).toString("base64");
  const fila = {
    ordenId,
    nombre: archivo.name.slice(0, 120) || "imagen",
    mime: archivo.type,
    tamano: archivo.size,
    datos,
    creadoPor: usuario.id,
    creadoEn: new Date(),
  };
  await db.transaction(async (tx) => {
    await tx.insert(otImagenes).values(fila).onConflictDoUpdate({ target: otImagenes.ordenId, set: fila });
    await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "imagen", usuarioId: usuario.id, resumen: `Subió la muestra ${fila.nombre}` });
  });

  revalidatePath(`/ordenes/${ordenId}`);
  revalidatePath("/produccion", "layout");
  return { ok: "Muestra guardada." };
}

export async function quitarImagenOrden(formData: FormData) {
  const usuario = await requerirPermiso("ordenes.editar");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [img] = await db.select({ ordenId: otImagenes.ordenId }).from(otImagenes).where(eq(otImagenes.id, id)).limit(1);
  if (!img) return;
  await db.transaction(async (tx) => {
    await tx.delete(otImagenes).where(eq(otImagenes.id, id));
    await registrarHistorial(tx, { entidad: "ot", entidadId: img.ordenId, accion: "imagen", usuarioId: usuario.id, resumen: "Quitó la muestra" });
  });
  revalidatePath(`/ordenes/${img.ordenId}`);
  revalidatePath("/produccion", "layout");
}

export type ArchivoState = { error?: string; ok?: string } | undefined;

/** Adjunta un archivo a la OT (PDF, JPG o PNG; el tipo se saca del contenido). */
export async function subirArchivoOrden(_prev: ArchivoState, formData: FormData): Promise<ArchivoState> {
  const usuario = await requerirPermiso("ordenes.editar");
  const ordenId = Number(formData.get("ordenId"));
  if (!Number.isInteger(ordenId)) return { error: "Orden inválida." };
  const archivo = formData.get("archivo");
  if (!(archivo instanceof File)) return { error: "Elegí un archivo." };
  const invalido = validarArchivoOt(archivo);
  if (invalido) return { error: invalido };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const mime = mimeDeContenido(bytes);
  if (!mime) return { error: "El archivo tiene que ser PDF, JPG o PNG." };

  const [o] = await db.select({ id: ordenesTrabajo.id }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, ordenId)).limit(1);
  if (!o) return { error: "La orden no existe." };

  const nombre = archivo.name.slice(0, 120) || "archivo";
  await db.transaction(async (tx) => {
    await tx.insert(otArchivos).values({ ordenId, nombre, mime, tamano: bytes.length, datos: Buffer.from(bytes).toString("base64"), creadoPor: usuario.id });
    await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "archivo", usuarioId: usuario.id, resumen: `Adjuntó el archivo ${nombre}` });
  });
  revalidatePath(`/ordenes/${ordenId}`);
  return { ok: "Archivo adjuntado." };
}

export async function quitarArchivoOrden(formData: FormData) {
  const usuario = await requerirPermiso("ordenes.editar");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [a] = await db.select({ ordenId: otArchivos.ordenId, nombre: otArchivos.nombre }).from(otArchivos).where(eq(otArchivos.id, id)).limit(1);
  if (!a) return;
  await db.transaction(async (tx) => {
    await tx.delete(otArchivos).where(eq(otArchivos.id, id));
    await registrarHistorial(tx, { entidad: "ot", entidadId: a.ordenId, accion: "archivo", usuarioId: usuario.id, resumen: `Quitó el archivo ${a.nombre}` });
  });
  revalidatePath(`/ordenes/${a.ordenId}`);
}

async function listaMaquinas(): Promise<MaquinaMinima[]> {
  return db
    .select({
      id: maquinas.id,
      sector: maquinas.sector,
      nombre: maquinas.nombre,
      codigo: maquinas.codigo,
      activa: maquinas.activa,
      principal: maquinas.principal,
      orden: maquinas.orden,
    })
    .from(maquinas);
}

export type AsignarMaquinaState = { error?: string; ok?: boolean } | undefined;

/**
 * Asigna (o quita) la maquina de una etapa pendiente, antes de iniciarla: la
 * cola de la tablet y la tele la ordenan por maquina y al iniciar se propone
 * esa. Una etapa ya iniciada no se toca: su maquina la elige la tablet.
 */
export async function asignarMaquinaEtapa(_prev: AsignarMaquinaState, formData: FormData): Promise<AsignarMaquinaState> {
  const usuario = await requerirPermiso("ordenes.editar", "produccion.control");
  const etapaId = Number(formData.get("etapaId"));
  if (!Number.isInteger(etapaId)) return { error: "Etapa inválida." };
  const [etapa] = await db
    .select({ id: otEtapas.id, ordenId: otEtapas.ordenId, sector: otEtapas.sector, estado: otEtapas.estado, maquinaId: otEtapas.maquinaId, estadoOt: ordenesTrabajo.estado })
    .from(otEtapas)
    .innerJoin(ordenesTrabajo, eq(otEtapas.ordenId, ordenesTrabajo.id))
    .where(eq(otEtapas.id, etapaId))
    .limit(1);
  if (!etapa) return { error: "La etapa no existe." };
  if (etapa.estadoOt !== "en_produccion" || etapa.estado !== "pendiente") {
    return { error: "Solo se asigna la máquina de una etapa que todavía no arrancó." };
  }
  const lista = await listaMaquinas();
  const elegida = elegirMaquinaAsignada(String(formData.get("maquina") ?? ""), lista, etapa.sector);
  if (!elegida.ok) return { error: elegida.error };
  if (elegida.maquinaId === etapa.maquinaId) return { ok: true };

  const nombre = (mid: number | null) => lista.find((m) => m.id === mid)?.nombre ?? null;
  const ok = await db.transaction(async (tx) => {
    const filas = await tx
      .update(otEtapas)
      .set({ maquinaId: elegida.maquinaId, actualizadoEn: new Date() })
      .where(and(eq(otEtapas.id, etapaId), eq(otEtapas.estado, "pendiente")))
      .returning({ id: otEtapas.id });
    if (filas.length === 0) return false;
    const nueva = nombre(elegida.maquinaId);
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: etapa.ordenId,
      accion: "etapa",
      usuarioId: usuario.id,
      resumen: nueva
        ? `Asignó ${ETIQUETA_SECTOR[etapa.sector]} a ${nueva}`
        : `Quitó la máquina asignada a ${ETIQUETA_SECTOR[etapa.sector]}`,
      cambios: [{ campo: `${ETIQUETA_SECTOR[etapa.sector]} · Máquina`, antes: nombre(etapa.maquinaId) ?? "—", despues: nueva ?? "—" }],
    });
    return true;
  });
  if (!ok) return { error: "La etapa arrancó mientras tanto. Recargá la página." };

  revalidatePath(`/ordenes/${etapa.ordenId}`);
  revalidatePath("/produccion");
  return { ok: true };
}

export type UrgenteState = { error?: string } | undefined;

/**
 * Marca o desmarca la OT como urgente sin pasar por el editor: va primera en
 * la cola de cada sector (tablet y tele) y la hoja impresa lo dice.
 */
export async function marcarUrgente(_prev: UrgenteState, formData: FormData): Promise<UrgenteState> {
  const usuario = await requerirPermiso("ordenes.editar", "produccion.control");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { error: "Orden inválida." };
  const urgente = formData.get("urgente") === "1";
  const ok = await db.transaction(async (tx) => {
    const filas = await tx
      .update(ordenesTrabajo)
      .set({
        datos: urgente
          ? sql`${ordenesTrabajo.datos} || '{"prioridad":"Urgente"}'::jsonb`
          : sql`${ordenesTrabajo.datos} - 'prioridad'`,
        actualizadoEn: new Date(),
      })
      .where(
        and(
          eq(ordenesTrabajo.id, id),
          inArray(ordenesTrabajo.estado, ["pendiente", "en_produccion"]),
          urgente
            ? sql`coalesce(${ordenesTrabajo.datos}->>'prioridad', '') <> 'Urgente'`
            : sql`${ordenesTrabajo.datos}->>'prioridad' = 'Urgente'`,
        ),
      )
      .returning({ id: ordenesTrabajo.id });
    if (filas.length === 0) return false;
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: id,
      accion: "editar",
      usuarioId: usuario.id,
      resumen: urgente ? "Marcó la OT como urgente" : "Quitó la marca de urgente",
      cambios: [{ campo: "Prioridad", antes: urgente ? "Normal" : "Urgente", despues: urgente ? "Urgente" : "Normal" }],
    });
    return true;
  });
  if (!ok) return { error: "La orden ya cambió o no está pendiente ni en producción. Recargá la página." };
  revalidatePath(`/ordenes/${id}`);
  revalidatePath("/ordenes");
  revalidatePath("/produccion");
  return undefined;
}
