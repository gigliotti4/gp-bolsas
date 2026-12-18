"use server";

import { and, eq, like, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { ESTADOS_PRESUPUESTO, clientes, comprobantes, pedidosWeb, presupuestoEventos, presupuestoItems, presupuestos } from "@/db/schema";
import { requerirPermiso, type UsuarioSesion } from "@/lib/auth";
import { esViolacionUnica } from "@/lib/db-errores";
import { ETIQUETA_TIPO_COMPROBANTE, calcularImportes, formatearNumeroComprobante, parsearComprobante } from "@/lib/facturacion";
import { clienteAlAlcance, presupuestoAlAlcance } from "@/lib/permisos";
import { ETIQUETA_ESTADO_PRESUPUESTO, notaSchema, puedeTransicionar, type EstadoPresupuesto } from "@/lib/presupuesto-estados";
import { calcularPresupuesto, presupuestoSchema, type ItemCalculado } from "@/lib/presupuesto-input";
import { aContextoPublico, contextoCotizacion, type ContextoPublico } from "@/lib/parametros";
import { vinculosDePresupuesto } from "@/lib/presupuestos";
import { fechaIso } from "@/lib/ot/formato";
import { cambiosPresupuesto, resumenEdicion, type PresupuestoParaHistorial } from "@/lib/historial";
import { registrarHistorial } from "@/lib/historial-datos";

/** Sin "presupuestos.todos" solo se tocan los presupuestos propios (los que creo el mismo usuario). */
function esPropio(usuario: UsuarioSesion, vendedorId: number): boolean {
  return presupuestoAlAlcance(usuario, vendedorId);
}

/** Corta la transaccion de edicion si el presupuesto ya no esta en borrador. */
class PresupuestoCambio extends Error {}

export type GuardarState =
  | {
      error?: string;
      erroresItems?: { item: number; mensaje: string }[];
      /** Si cambiaron el dolar o los parametros: los datos nuevos para recalcular en pantalla. */
      contextoNuevo?: ContextoPublico;
    }
  | undefined;

function filasItems(presupuestoId: number, items: ItemCalculado[]) {
  return items.map((it, i) => ({
    presupuestoId,
    orden: i + 1,
    descripcion: it.descripcion === "" ? null : it.descripcion,
    codigoInterno: it.codigoInterno === "" ? null : it.codigoInterno,
    entrada: it.entrada,
    resultado: it.resultado,
    cantidad: it.cantidad,
    precio: it.precio,
  }));
}

export async function guardarPresupuesto(
  _prev: GuardarState,
  formData: FormData,
): Promise<GuardarState> {
  const usuario = await requerirPermiso("presupuestos.editar");

  let crudo: unknown;
  try {
    crudo = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "No se pudo leer el presupuesto. Recargá la página e intentá de nuevo." };
  }
  const r = presupuestoSchema.safeParse(crudo);
  if (!r.success) {
    return { error: r.error.issues[0]?.message ?? "Datos inválidos." };
  }
  const p = r.data;

  const [cliente] = await db.select().from(clientes).where(eq(clientes.id, p.clienteId)).limit(1);
  if (!cliente || !cliente.activo) return { error: "El cliente elegido no existe o está inactivo." };
  if (!clienteAlAlcance(usuario, cliente.vendedorId)) {
    // Sin "clientes.todos" se cotiza solo a clientes propios; al editar se puede conservar el cliente que ya tenia.
    const idTexto = formData.get("presupuestoId");
    const idPrevio = idTexto === null ? NaN : Number(idTexto);
    const [previo] = Number.isInteger(idPrevio)
      ? await db
          .select({ clienteId: presupuestos.clienteId, vendedorId: presupuestos.vendedorId })
          .from(presupuestos)
          .where(eq(presupuestos.id, idPrevio))
          .limit(1)
      : [];
    if (!previo || previo.clienteId !== p.clienteId || !esPropio(usuario, previo.vendedorId)) {
      return { error: "Ese cliente no está asignado a vos." };
    }
  }

  // Siempre se recalcula con los parametros y el dolar de este momento.
  const ctx = await contextoCotizacion();
  const cambio =
    ctx.parametros.id !== p.parametrosId || Math.abs(ctx.dolar.venta - p.dolar) > 0.005;
  if (cambio) {
    return {
      error:
        "Cambió el dólar o los parámetros mientras armabas el presupuesto. Se actualizaron los precios: revisalos y guardá de nuevo.",
      contextoNuevo: aContextoPublico(ctx),
    };
  }

  const calculo = calcularPresupuesto(p, ctx.tarifas);
  if (!calculo.ok) return { erroresItems: calculo.errores };

  // Edicion de un borrador existente: se reemplazan cabecera e items.
  const idEditado = formData.get("presupuestoId");
  if (idEditado !== null) {
    const id = Number(idEditado);
    if (!Number.isInteger(id)) return { error: "Presupuesto inválido." };
    const [actual] = await db.select().from(presupuestos).where(eq(presupuestos.id, id)).limit(1);
    if (actual && !esPropio(usuario, actual.vendedorId)) return { error: "Ese presupuesto no es tuyo." };
    if (!actual) return { error: "El presupuesto no existe." };
    if (actual.estado !== "borrador") {
      return { error: "Solo se pueden editar presupuestos en borrador. Usá Duplicar para crear uno nuevo." };
    }
    // Foto de antes y despues para el historial.
    const [itemsAntes, clienteAntes] = await Promise.all([
      db
        .select({
          descripcion: presupuestoItems.descripcion,
          codigoInterno: presupuestoItems.codigoInterno,
          cantidad: presupuestoItems.cantidad,
          precio: presupuestoItems.precio,
          entrada: presupuestoItems.entrada,
        })
        .from(presupuestoItems)
        .where(eq(presupuestoItems.presupuestoId, id))
        .orderBy(presupuestoItems.orden),
      actual.clienteId === cliente.id
        ? Promise.resolve([{ razonSocial: cliente.razonSocial }])
        : db.select({ razonSocial: clientes.razonSocial }).from(clientes).where(eq(clientes.id, actual.clienteId)).limit(1),
    ]);
    const antes: PresupuestoParaHistorial = {
      cliente: clienteAntes[0]?.razonSocial ?? "—",
      condicion: actual.condicion,
      conFactura: actual.conFactura,
      cobraPolimero: actual.cobraPolimero,
      validezDias: actual.validezDias,
      notas: actual.notas,
      dolar: actual.dolar,
      items: itemsAntes,
    };
    const despues: PresupuestoParaHistorial = {
      cliente: cliente.razonSocial,
      condicion: p.condicion,
      conFactura: p.conFactura,
      cobraPolimero: p.cobraPolimero,
      validezDias: p.validezDias,
      notas: p.notas === "" ? null : p.notas,
      dolar: ctx.dolar.venta,
      items: calculo.items.map((it) => ({
        descripcion: it.descripcion === "" ? null : it.descripcion,
        codigoInterno: it.codigoInterno === "" ? null : it.codigoInterno,
        cantidad: it.cantidad,
        precio: it.precio,
        entrada: it.entrada,
      })),
    };
    const cambios = cambiosPresupuesto(antes, despues);
    // Los items se reemplazan enteros: solo un borrador sin OT, nota de venta ni
    // facturas (las transiciones no dejan volver a borrador a uno que las tenga).
    const vinculos = await vinculosDePresupuesto(id);
    if (vinculos.tieneOrdenes || vinculos.tieneNotaVenta || vinculos.tieneComprobantes) {
      return { error: "Este presupuesto ya tiene OT, nota de venta o facturas: no se puede editar. Usá Duplicar para crear uno nuevo." };
    }
    try {
      await db.transaction(async (tx) => {
        const editado = await tx
          .update(presupuestos)
          .set({
            clienteId: p.clienteId,
            parametrosId: ctx.parametros.id,
            condicion: p.condicion,
            conFactura: p.conFactura,
            cobraPolimero: p.cobraPolimero,
            dolar: ctx.dolar.venta,
            validezDias: p.validezDias,
            notas: p.notas === "" ? null : p.notas,
            actualizadoEn: new Date(),
          })
          // Si mientras tanto lo enviaron o aceptaron, no se pisa.
          .where(and(eq(presupuestos.id, id), eq(presupuestos.estado, "borrador")))
          .returning({ id: presupuestos.id });
        if (editado.length === 0) throw new PresupuestoCambio();
        await tx.delete(presupuestoItems).where(eq(presupuestoItems.presupuestoId, id));
        await tx.insert(presupuestoItems).values(filasItems(id, calculo.items));
        await registrarHistorial(tx, {
          entidad: "presupuesto",
          entidadId: id,
          accion: "editar",
          usuarioId: usuario.id,
          resumen: resumenEdicion(`el presupuesto ${actual.numero}`, cambios),
          cambios,
        });
      });
    } catch (e) {
      if (e instanceof PresupuestoCambio) {
        return { error: "El presupuesto dejó de estar en borrador mientras lo editabas. Recargá la página." };
      }
      throw e;
    }
    revalidatePath("/presupuestos");
    revalidatePath(`/presupuestos/${id}`);
    redirect(`/presupuestos/${id}`);
  }

  // Si sale de un pedido del cotizador web, ese pedido queda presupuestado.
  const pedidoWebTexto = formData.get("pedidoWebId");
  const pedidoWebId = pedidoWebTexto === null ? NaN : Number(pedidoWebTexto);

  // El año de la fabrica: el 31/12 a la noche en Argentina ya es 1/1 en UTC.
  const anio = fechaIso(new Date()).slice(0, 4);
  let nuevoId: number | null = null;

  for (let intento = 0; intento < 4 && nuevoId === null; intento++) {
    try {
      nuevoId = await db.transaction(async (tx) => {
        // El mayor por numero, no por texto: "2026-10000" va despues de "2026-9999".
        const [ultimo] = await tx
          .select({ n: sql<number | null>`max(cast(split_part(${presupuestos.numero}, '-', 2) as integer))` })
          .from(presupuestos)
          .where(like(presupuestos.numero, `${anio}-%`));
        const siguiente = Number(ultimo?.n ?? 0) + 1;
        const numero = `${anio}-${String(siguiente).padStart(4, "0")}`;

        const [pres] = await tx
          .insert(presupuestos)
          .values({
            numero,
            clienteId: p.clienteId,
            vendedorId: usuario.id,
            parametrosId: ctx.parametros.id,
            condicion: p.condicion,
            conFactura: p.conFactura,
            cobraPolimero: p.cobraPolimero,
            dolar: ctx.dolar.venta,
            validezDias: p.validezDias,
            notas: p.notas === "" ? null : p.notas,
          })
          .returning({ id: presupuestos.id });

        await tx.insert(presupuestoItems).values(filasItems(pres.id, calculo.items));
        const desdeWeb = Number.isInteger(pedidoWebId)
          ? await tx
              .update(pedidosWeb)
              .set({ estado: "convertido", presupuestoId: pres.id, atendidoPor: usuario.id, atendidoEn: new Date() })
              .where(and(eq(pedidosWeb.id, pedidoWebId), eq(pedidosWeb.estado, "nuevo")))
              .returning({ id: pedidosWeb.id })
          : [];
        const n = calculo.items.length;
        await registrarHistorial(tx, {
          entidad: "presupuesto",
          entidadId: pres.id,
          accion: "crear",
          usuarioId: usuario.id,
          resumen:
            `Creó el presupuesto ${numero} para ${cliente.razonSocial} (${n} ${n === 1 ? "ítem" : "ítems"})` +
            (desdeWeb.length > 0 ? ` desde el pedido web #${pedidoWebId}` : ""),
        });
        return pres.id;
      });
    } catch (e) {
      // Dos usuarios guardando a la vez pueden pedir el mismo numero: se reintenta.
      if (!esViolacionUnica(e) || intento === 3) throw e;
    }
  }

  revalidatePath("/presupuestos");
  if (Number.isInteger(pedidoWebId)) revalidatePath("/presupuestos/web");
  redirect(`/presupuestos/${nuevoId}`);
}

export type SeguimientoState = { error?: string; ok?: string } | undefined;

/**
 * Cambio de estado con transiciones validadas y registro en la bitacora.
 * La nota es opcional ("mandado por WhatsApp").
 */
export async function cambiarEstadoPresupuesto(_prev: SeguimientoState, formData: FormData): Promise<SeguimientoState> {
  const usuario = await requerirPermiso("presupuestos.editar");
  const id = Number(formData.get("id"));
  const estado = String(formData.get("estado"));
  if (!Number.isInteger(id)) return { error: "Presupuesto inválido." };
  if (!(ESTADOS_PRESUPUESTO as readonly string[]).includes(estado)) return { error: "Estado inválido." };
  const nota = notaSchema.safeParse(formData.get("nota") ?? "");
  if (!nota.success) return { error: nota.error.issues[0].message };

  const [actual] = await db
    .select({ estado: presupuestos.estado, vendedorId: presupuestos.vendedorId })
    .from(presupuestos)
    .where(eq(presupuestos.id, id))
    .limit(1);
  if (!actual) return { error: "El presupuesto no existe." };
  if (!esPropio(usuario, actual.vendedorId)) return { error: "Ese presupuesto no es tuyo." };
  const vinculos = await vinculosDePresupuesto(id);
  const a = estado as EstadoPresupuesto;
  if (!puedeTransicionar(actual.estado, a, { esAdmin: usuario.rol === "admin", ...vinculos })) {
    const motivo =
      vinculos.tieneOrdenes || vinculos.tieneNotaVenta || vinculos.tieneComprobantes
        ? " Ya tiene OT, nota de venta o facturas cargadas."
        : "";
    return { error: `No se puede pasar de "${ETIQUETA_ESTADO_PRESUPUESTO[actual.estado]}" a "${ETIQUETA_ESTADO_PRESUPUESTO[a]}".${motivo}` };
  }

  const ahora = new Date();
  const cambiado = await db.transaction(async (tx) => {
    // Si otro usuario lo cambio mientras tanto, no se pisa.
    const filas = await tx
      .update(presupuestos)
      .set({ estado: a, estadoEn: ahora, actualizadoEn: ahora })
      .where(and(eq(presupuestos.id, id), eq(presupuestos.estado, actual.estado)))
      .returning({ id: presupuestos.id });
    if (filas.length === 0) return false;
    await tx.insert(presupuestoEventos).values({
      presupuestoId: id,
      tipo: "estado",
      de: actual.estado,
      a,
      nota: nota.data === "" ? null : nota.data,
      usuarioId: usuario.id,
      creadoEn: ahora,
    });
    await registrarHistorial(tx, {
      entidad: "presupuesto",
      entidadId: id,
      accion: "estado",
      usuarioId: usuario.id,
      resumen:
        `Cambió el estado de ${ETIQUETA_ESTADO_PRESUPUESTO[actual.estado]} a ${ETIQUETA_ESTADO_PRESUPUESTO[a]}` +
        (nota.data === "" ? "" : `: ${nota.data}`),
      creadoEn: ahora,
    });
    return true;
  });
  if (!cambiado) return { error: "El presupuesto cambió de estado mientras tanto. Recargá la página." };

  revalidatePath("/presupuestos");
  revalidatePath(`/presupuestos/${id}`);
  revalidatePath("/");
  return { ok: a === "aceptado" ? "Aceptado. Ahora: generar las OT desde cada ítem y registrar la factura más abajo." : "Estado actualizado." };
}

/** Nota de seguimiento comercial: "llamé", "pidió cambio de medida". */
export async function agregarNotaPresupuesto(_prev: SeguimientoState, formData: FormData): Promise<SeguimientoState> {
  const usuario = await requerirPermiso("presupuestos.editar");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { error: "Presupuesto inválido." };
  const nota = notaSchema.min(1, "Escribí la nota.").safeParse(formData.get("nota") ?? "");
  if (!nota.success) return { error: nota.error.issues[0].message };
  const [existe] = await db.select({ vendedorId: presupuestos.vendedorId }).from(presupuestos).where(eq(presupuestos.id, id)).limit(1);
  if (!existe) return { error: "El presupuesto no existe." };
  if (!esPropio(usuario, existe.vendedorId)) return { error: "Ese presupuesto no es tuyo." };
  await db.transaction(async (tx) => {
    await tx.insert(presupuestoEventos).values({ presupuestoId: id, tipo: "nota", nota: nota.data, usuarioId: usuario.id });
    await registrarHistorial(tx, { entidad: "presupuesto", entidadId: id, accion: "nota", usuarioId: usuario.id, resumen: `Nota: ${nota.data}` });
  });
  revalidatePath(`/presupuestos/${id}`);
  return { ok: "Nota agregada." };
}

// --- Facturacion (registro de lo emitido en iPN/ARCA) ---------------------------

export type ComprobanteState = { error?: string; ok?: string } | undefined;

function crudoDe(formData: FormData, claves: string[]): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const k of claves) salida[k] = String(formData.get(k) ?? "");
  return salida;
}

/**
 * Registra una factura o nota de credito ya emitida (por iPN o en el portal de
 * ARCA) contra un presupuesto aceptado. IVA y total se recalculan aca.
 */
export async function registrarComprobante(_prev: ComprobanteState, formData: FormData): Promise<ComprobanteState> {
  const usuario = await requerirPermiso("facturacion");
  const presupuestoId = Number(formData.get("presupuestoId"));
  if (!Number.isInteger(presupuestoId)) return { error: "Presupuesto inválido." };
  const r = parsearComprobante(crudoDe(formData, ["tipo", "puntoVenta", "numero", "fecha", "neto", "alicuota", "cae", "caeVence", "detalle"]));
  if (!r.ok) return { error: r.error };
  const d = r.datos;

  const [p] = await db
    .select({ estado: presupuestos.estado, clienteId: presupuestos.clienteId, vendedorId: presupuestos.vendedorId })
    .from(presupuestos)
    .where(eq(presupuestos.id, presupuestoId))
    .limit(1);
  if (!p) return { error: "El presupuesto no existe." };
  if (!esPropio(usuario, p.vendedorId)) return { error: "Ese presupuesto no es tuyo." };
  if (p.estado !== "aceptado") return { error: "Solo se factura un presupuesto aceptado." };

  const importes = calcularImportes(d.neto, d.alicuota);
  try {
    await db.transaction(async (tx) => {
      // Bloquea el presupuesto: no se modifica ni anula su nota de venta mientras se registra la factura.
      const [vigente] = await tx.select({ estado: presupuestos.estado }).from(presupuestos).where(eq(presupuestos.id, presupuestoId)).for("update");
      if (vigente?.estado !== "aceptado") throw new PresupuestoCambio();
      await tx.insert(comprobantes).values({
        presupuestoId,
        clienteId: p.clienteId,
        tipo: d.tipo,
        puntoVenta: d.puntoVenta,
        numero: d.numero,
        fecha: d.fecha,
        neto: importes.neto,
        alicuota: d.alicuota,
        iva: importes.iva,
        total: importes.total,
        cae: d.cae === "" ? null : d.cae,
        caeVence: d.caeVence === "" ? null : d.caeVence,
        detalle: d.detalle === "" ? null : d.detalle,
        origen: "ipn",
        creadoPor: usuario.id,
      });
      await registrarHistorial(tx, {
        entidad: "presupuesto",
        entidadId: presupuestoId,
        accion: "factura",
        usuarioId: usuario.id,
        resumen: `Registró ${ETIQUETA_TIPO_COMPROBANTE[d.tipo]} ${formatearNumeroComprobante(d.puntoVenta, d.numero)} por $ ${importes.total.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      });
    });
  } catch (e) {
    if (e instanceof PresupuestoCambio) return { error: "El presupuesto dejó de estar aceptado. Recargá la página." };
    if (esViolacionUnica(e)) {
      return { error: `Ya hay un comprobante ${ETIQUETA_TIPO_COMPROBANTE[d.tipo]} ${formatearNumeroComprobante(d.puntoVenta, d.numero)} registrado.` };
    }
    throw e;
  }
  revalidatePath("/presupuestos");
  revalidatePath(`/presupuestos/${presupuestoId}`);
  revalidatePath("/");
  return { ok: `${ETIQUETA_TIPO_COMPROBANTE[d.tipo]} ${formatearNumeroComprobante(d.puntoVenta, d.numero)} registrada.` };
}

/** Borra un registro cargado por error. No es una anulacion fiscal: para eso va una nota de credito. */
export async function eliminarComprobante(formData: FormData) {
  const usuario = await requerirPermiso("facturacion");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [c] = await db
    .select({
      presupuestoId: comprobantes.presupuestoId,
      tipo: comprobantes.tipo,
      puntoVenta: comprobantes.puntoVenta,
      numero: comprobantes.numero,
      vendedorId: presupuestos.vendedorId,
    })
    .from(comprobantes)
    .innerJoin(presupuestos, eq(comprobantes.presupuestoId, presupuestos.id))
    .where(eq(comprobantes.id, id))
    .limit(1);
  if (!c || !esPropio(usuario, c.vendedorId)) return;
  await db.transaction(async (tx) => {
    await tx.delete(comprobantes).where(eq(comprobantes.id, id));
    await registrarHistorial(tx, {
      entidad: "presupuesto",
      entidadId: c.presupuestoId,
      accion: "factura",
      usuarioId: usuario.id,
      resumen: `Eliminó el registro de ${ETIQUETA_TIPO_COMPROBANTE[c.tipo]} ${formatearNumeroComprobante(c.puntoVenta, c.numero)}`,
    });
  });
  revalidatePath("/presupuestos");
  revalidatePath(`/presupuestos/${c.presupuestoId}`);
  revalidatePath("/");
}
