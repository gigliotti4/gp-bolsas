import "server-only";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { and, eq, inArray, isNull, like, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  asanaSincronizacion,
  asanaTareas,
  clientes,
  maquinas,
  ordenesTrabajo,
  otArchivos,
  otBobinas,
  otEtapas,
  otImagenes,
  otTramos,
  usuarios,
  vendedores,
  type LecturaAsana,
} from "@/db/schema";
import { mimeDeContenido, ARCHIVO_OT_MAX_BYTES } from "@/lib/archivo-ot";
import { esViolacionUnica } from "@/lib/db-errores";
import { cambiosOt, type CambioHistorial } from "@/lib/historial";
import { registrarHistorial } from "@/lib/historial-datos";
import { maquinaAlPasarAProduccion } from "@/lib/maquinas";
import { usaBobinas } from "@/lib/ot/bobinas";
import { calcularOt } from "@/lib/ot/calculo";
import { diferenciaEtapas, etapasNuevas, ordenDeSector } from "@/lib/ot/etapas";
import { otDatosSchema, type OtDatos } from "@/lib/ot/input";
import { prefijoMes, siguienteNumero, ultimoNumero } from "@/lib/ot/numero";
import { ETIQUETA_SECTOR, type EstadoOt, type Sector } from "@/lib/ot/opciones";
import { ETIQUETA_ESTADO_ADMIN, columnaConfeccion, columnaExtrusion, columnaImpresion, sectorActual, type EstadoAdmin } from "@/lib/tablero-ot";
import { adjuntos as listarAdjuntos, bajarAdjunto, proyectosProduccion, tarea as leerTareaApi, tareasModificadas, ErrorAsana } from "./api";
import { textoDePdf } from "./pdf-texto";
import {
  aplicarCambios,
  camposCambiados,
  codigoDeTarea,
  datosDeTarea,
  entregaDe,
  leerTarea,
  normalizar,
  numeroClienteDe,
  numeroDeTarea,
  ocDeTarea,
  type TareaAsana,
  type TareaLeida,
  type Ubicacion,
} from "./tarea";

/**
 * Sincronizacion Asana -> sistema (decidida el 2026-12-28). Cada 5 minutos
 * (`programar.ts`) o con "Sincronizar ahora": pide a Asana las tareas de los
 * cuatro tableros que cambiaron desde la ultima vez y, por cada una,
 * - si es nueva, crea la OT (con su PDF, su boceto como muestra y el estado
 *   segun la columna);
 * - si ya tiene OT y la OT no arranco en la tablet (sin tramos ni bobinas),
 *   copia lo que cambio en Asana desde la lectura anterior y la mueve de
 *   columna, de sector o a Administracion como en Asana;
 * - si ya arranco, no pisa nada de produccion: anota en el historial lo que
 *   cambio en Asana y lo deja como aviso; solo copia la columna del tablero si
 *   la tarea sigue en el mismo sector.
 * Nunca escribe en Asana.
 */

const INTERVALO_SOLAPE_MS = 5 * 60_000;

export type ResultadoSincronizacion = {
  omitida?: string;
  creadas: string[];
  actualizadas: string[];
  avisos: string[];
  errores: string[];
  revisadas: number;
};

type Estado = { corriendo: boolean };
const estado = globalThis as unknown as { __asanaSync?: Estado };
estado.__asanaSync ??= { corriendo: false };

const textoUbicacion = (t: TareaAsana) =>
  t.ubicaciones
    .filter((u) => u.proyecto)
    .map((u) => `${u.proyecto} / ${u.seccion}`)
    .join(" · ") || "sin proyecto";

/** Usuario a cuyo nombre queda en el historial lo que hace la sincronizacion. */
export const EMAIL_USUARIO_ASANA = "asana@gpbolsas.local";

/**
 * El usuario "Asana": inactivo, sin permisos y con una contrasena al azar que
 * nadie conoce, asi que no puede entrar. Se crea solo la primera vez.
 */
async function usuarioSistema(): Promise<number> {
  const [u] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, EMAIL_USUARIO_ASANA));
  if (u) return u.id;
  const hash = await bcrypt.hash(randomBytes(32).toString("base64url"), 12);
  await db
    .insert(usuarios)
    .values({ nombre: "Asana", email: EMAIL_USUARIO_ASANA, passwordHash: hash, rol: "operario", permisos: [], activo: false })
    .onConflictDoNothing();
  const [creado] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, EMAIL_USUARIO_ASANA));
  return creado.id;
}

export async function sincronizarAsana(): Promise<ResultadoSincronizacion> {
  const r: ResultadoSincronizacion = { creadas: [], actualizadas: [], avisos: [], errores: [], revisadas: 0 };
  if (estado.__asanaSync!.corriendo) return { ...r, omitida: "Ya hay una sincronización en curso." };
  estado.__asanaSync!.corriendo = true;
  const inicio = new Date();
  try {
    const [fila] = await db.select().from(asanaSincronizacion).where(eq(asanaSincronizacion.id, 1));
    const desde = new Date((fila?.desde ?? new Date(inicio.getTime() - 7 * 86_400_000)).getTime() - INTERVALO_SOLAPE_MS);
    const usuarioId = await usuarioSistema();

    const tareas = new Map<string, TareaAsana>();
    for (const p of await proyectosProduccion()) {
      for (const t of await tareasModificadas(p.gid, desde)) tareas.set(t.gid, t);
    }
    // Las que fallaron la vez anterior se vuelven a intentar aunque no hayan cambiado.
    const conError = await db.select({ gid: asanaTareas.gid, nombre: asanaTareas.nombre }).from(asanaTareas).where(eq(asanaTareas.estado, "error"));
    for (const { gid, nombre } of conError) {
      if (tareas.has(gid)) continue;
      try {
        tareas.set(gid, await leerTareaApi(gid));
      } catch (e) {
        // Una que no se puede leer no frena a las demas. Si la borraron en Asana, no se vuelve a pedir.
        if (e instanceof ErrorAsana && e.estado === 404) {
          await db.update(asanaTareas).set({ estado: "ignorada", mensaje: "se borró en Asana", sincronizadaEn: new Date() }).where(eq(asanaTareas.gid, gid));
        } else {
          r.errores.push(`${nombre.slice(0, 60)}: ${e instanceof Error ? e.message : String(e)}`);
        }
      }
    }

    for (const t of tareas.values()) {
      r.revisadas++;
      try {
        await procesarTarea(t, usuarioId, r);
      } catch (e) {
        const mensaje = e instanceof Error ? e.message : String(e);
        r.errores.push(`${t.nombre.slice(0, 60)}: ${mensaje}`);
        await db
          .insert(asanaTareas)
          .values({ gid: t.gid, nombre: t.nombre, ubicacion: textoUbicacion(t), modificadaEn: new Date(t.modificada), estado: "error", mensaje: mensaje.slice(0, 500) })
          .onConflictDoUpdate({ target: asanaTareas.gid, set: { estado: "error", mensaje: mensaje.slice(0, 500), sincronizadaEn: new Date() } });
      }
    }
    await guardarEstado(inicio, true, resumenDe(r));
    return r;
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    r.errores.push(mensaje);
    await guardarEstado(null, false, mensaje).catch(() => {});
    return r;
  } finally {
    estado.__asanaSync!.corriendo = false;
  }
}

function resumenDe(r: ResultadoSincronizacion): string {
  return [
    `${r.revisadas} tareas revisadas`,
    r.creadas.length ? `${r.creadas.length} OT nuevas` : "",
    r.actualizadas.length ? `${r.actualizadas.length} actualizadas` : "",
    r.avisos.length ? `${r.avisos.length} avisos` : "",
    r.errores.length ? `${r.errores.length} con error` : "",
  ].filter(Boolean).join(", ");
}

/** `desde` null: la corrida fallo y la proxima vuelve a pedir desde el mismo momento. */
async function guardarEstado(desde: Date | null, ok: boolean, resumen: string) {
  const ahora = new Date();
  await db
    .insert(asanaSincronizacion)
    .values({ id: 1, desde: desde ?? new Date(ahora.getTime() - 7 * 86_400_000), corridaEn: ahora, ok, resumen })
    .onConflictDoUpdate({ target: asanaSincronizacion.id, set: { ...(desde ? { desde } : {}), corridaEn: ahora, ok, resumen } });
}

// --- Una tarea -------------------------------------------------------------

/** Marca del mensaje de una tarea con OT a la que le faltan adjuntos (se reintentan en cada vuelta). */
const SIN_COPIAR = "adjuntos sin copiar, se reintenta: ";
const textoSinCopiar = (aviso: string | null, cuales: string) => `${aviso ? `${aviso}; ` : ""}${SIN_COPIAR}${cuales}`.slice(0, 500);

async function procesarTarea(t: TareaAsana, usuarioId: number, r: ResultadoSincronizacion) {
  const [fila] = await db.select().from(asanaTareas).where(eq(asanaTareas.gid, t.gid));
  if (fila && fila.estado !== "error" && new Date(t.modificada).getTime() <= fila.modificadaEn.getTime()) return;

  const leida0 = leerTarea(t, null);
  const ubicacion = leida0.ubicacion;
  const base = { gid: t.gid, nombre: t.nombre, ubicacion: textoUbicacion(t), modificadaEn: new Date(t.modificada) };

  // Sin OT: solo se crean las que estan en un sector o pendientes. Las que ya pasaron a
  // Administracion (o estan completadas) son de antes de la sincronizacion.
  if (ubicacion.tipo === "ignorar" || (!fila?.ordenId && (t.completada || ubicacion.tipo === "admin"))) {
    const motivo = ubicacion.tipo === "ignorar" ? ubicacion.motivo : "ya estaba en Administración o cerrada, sin OT en el sistema";
    await db.insert(asanaTareas).values({ ...base, estado: "ignorada", mensaje: motivo }).onConflictDoUpdate({ target: asanaTareas.gid, set: { ...base, estado: "ignorada", mensaje: motivo, sincronizadaEn: new Date() } });
    return;
  }

  const lista = await listarAdjuntos(t.gid);
  const pdf = lista.find((a) => /\.pdf$/i.test(a.nombre) && a.url);
  const bytesPdf = pdf?.url ? await bajarAdjunto(pdf.url, ARCHIVO_OT_MAX_BYTES) : null;
  const texto = bytesPdf && mimeDeContenido(bytesPdf) === "application/pdf" ? await textoDePdf(bytesPdf) : null;
  const leida = leerTarea(t, texto);
  if (leida.ubicacion.tipo === "ignorar") return;

  const v = otDatosSchema.safeParse(datosDeTarea(leida));
  if (!v.success) throw new Error(`datos inválidos: ${v.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ").slice(0, 300)}`);
  const lectura: LecturaAsana = {
    datos: v.data,
    entrega: entregaDe(leida),
    codigo: codigoDeTarea(leida),
    oc: ocDeTarea(leida),
    trabajo: (leida.notas.trabajo || leida.titulo.descripcion).slice(0, 200),
    numeroCliente: numeroClienteDe(leida),
    ubicacion: base.ubicacion,
  };

  let ordenId = fila?.ordenId ?? null;
  let mensaje: string | null = null;
  if (!ordenId) {
    const creada = await crearOt(t, leida, lectura, base, usuarioId);
    ordenId = creada.id;
    r.creadas.push(creada.numero);
    mensaje = creada.aviso;
    if (creada.aviso) r.avisos.push(`${creada.numero}: ${creada.aviso}`);
  } else {
    const res = await actualizarOt(ordenId, fila?.lectura ?? null, lectura, leida, t, usuarioId);
    if (res.cambio) r.actualizadas.push(res.numero);
    if (res.aviso) {
      r.avisos.push(`${res.numero}: ${res.aviso}`);
      mensaje = res.aviso;
    }
  }

  const conocidos = new Set(fila?.adjuntos ?? []);
  const fallidos = await copiarAdjuntos(t.gid, ordenId, lista.filter((a) => !conocidos.has(a.gid)), usuarioId);
  // Los que fallaron quedan con la tarea en "error": en la proxima vuelta se reintentan solo esos.
  if (fallidos.length) r.avisos.push(`${t.nombre.slice(0, 60)}: ${SIN_COPIAR}${fallidos.map((a) => a.nombre).join(", ")}`);
  // Al reintentar solo adjuntos no se pierde el aviso de la vez anterior (p. ej. "quedó pendiente").
  if (!mensaje && fila?.ordenId && fila.estado === "error" && fila.mensaje?.includes(SIN_COPIAR)) {
    mensaje = fila.mensaje.split(SIN_COPIAR)[0].replace(/; $/, "") || null;
  }
  const malos = new Set(fallidos.map((a) => a.gid));
  const set = {
    ...base,
    ordenId,
    lectura,
    adjuntos: lista.map((a) => a.gid).filter((gid) => !malos.has(gid)),
    estado: fallidos.length ? "error" : "ok",
    mensaje: fallidos.length ? textoSinCopiar(mensaje, fallidos.map((a) => a.nombre).join(", ")) : mensaje,
    sincronizadaEn: new Date(),
  };
  await db.insert(asanaTareas).values(set).onConflictDoUpdate({ target: asanaTareas.gid, set });
}

// --- Alta --------------------------------------------------------------------

const VENDEDORA_DE_ENCARGADO: [RegExp, string][] = [
  [/delfi/i, "gelpi"],
  [/nata|natu/i, "meert"],
];

async function clienteDeTarea(leida: TareaLeida, numeroCliente: string | null, tx: Tx): Promise<{ id: number; nuevo: boolean }> {
  if (numeroCliente) {
    const [c] = await tx.select({ id: clientes.id }).from(clientes).where(eq(clientes.codigo, numeroCliente)).orderBy(clientes.id).limit(1);
    if (c) return { id: c.id, nuevo: false };
  }
  const nombre = leida.titulo.cliente.trim();
  if (nombre.length >= 3) {
    const candidatos = await tx
      .select({ id: clientes.id, razon: clientes.razonSocial, fantasia: clientes.nombreFantasia })
      .from(clientes)
      .where(sql`${clientes.razonSocial} ilike ${"%" + nombre + "%"} or ${clientes.nombreFantasia} ilike ${"%" + nombre + "%"}`)
      .limit(5);
    const exacto = candidatos.filter((c) => normalizar(c.razon) === normalizar(nombre) || normalizar(c.fantasia ?? "") === normalizar(nombre));
    const elegido = exacto.length === 1 ? exacto[0] : candidatos.length === 1 ? candidatos[0] : null;
    if (elegido) return { id: elegido.id, nuevo: false };
  }
  const apellido = VENDEDORA_DE_ENCARGADO.find(([re]) => re.test(leida.notas.encargado))?.[1];
  const [vendedor] = apellido ? await tx.select({ id: vendedores.id }).from(vendedores).where(sql`lower(${vendedores.nombre}) like ${apellido + "%"}`).limit(1) : [];
  const [c] = await tx
    .insert(clientes)
    .values({
      razonSocial: (nombre || "Cliente de Asana").slice(0, 120),
      codigo: numeroCliente,
      vendedorId: vendedor?.id ?? null,
      notas: `Alta automática desde Asana (${new Date().toISOString().slice(0, 10)}): completar CUIT, condición frente al IVA, dirección y teléfono.`,
    })
    .returning({ id: clientes.id });
  return { id: c.id, nuevo: true };
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Etapas segun donde esta la tarea: las de antes del sector de Asana, terminadas. */
function filasEtapas(datos: OtDatos, ubicacion: Ubicacion, ahora: Date) {
  if (ubicacion.tipo === "pendiente" || ubicacion.tipo === "ignorar") return [];
  const nuevas = etapasNuevas(datos);
  const ordenActual = ubicacion.tipo === "admin" ? Infinity : ordenDeSector(ubicacion.sector);
  const tercero = ubicacion.tipo === "sector" && ubicacion.sector === "extrusion" && ubicacion.tercero;
  return nuevas.map((e) => {
    const terminada = e.orden < ordenActual;
    const enCurso = !terminada && tercero && e.sector === "extrusion";
    return {
      sector: e.sector,
      orden: e.orden,
      estado: terminada ? ("terminada" as const) : enCurso ? ("en_curso" as const) : ("pendiente" as const),
      iniciadaEn: terminada || enCurso ? ahora : null,
      ultimoInicioEn: enCurso ? ahora : null,
      terminadaEn: terminada ? ahora : null,
    };
  });
}

function columnaAutomatica(sector: Sector, d: OtDatos, enCursoSinMaquina: boolean): string {
  return sector === "extrusion" ? columnaExtrusion(d, enCursoSinMaquina) : sector === "impresion" ? columnaImpresion(d, "pendiente") : columnaConfeccion(d);
}

/** Columna elegida a mano segun la seccion de Asana (null si es la automatica). */
function columnaManual(ubicacion: Ubicacion, d: OtDatos): { sector: Sector; columna: string | null } | null {
  if (ubicacion.tipo !== "sector") return null;
  const tercero = ubicacion.sector === "extrusion" && ubicacion.tercero;
  const auto = columnaAutomatica(ubicacion.sector, d, tercero);
  return { sector: ubicacion.sector, columna: ubicacion.columna && ubicacion.columna !== auto ? ubicacion.columna : null };
}

async function extrusoraDe(d: OtDatos, tx: Tx): Promise<number | null> {
  const lista = await tx.select({ id: maquinas.id, sector: maquinas.sector, nombre: maquinas.nombre, codigo: maquinas.codigo, activa: maquinas.activa, principal: maquinas.principal, orden: maquinas.orden }).from(maquinas);
  return maquinaAlPasarAProduccion(lista, d.extrusion.maquina);
}

/**
 * Crea la OT y, en la misma transaccion, el vinculo con la tarea: si despues
 * falla un adjunto o se reinicia el servidor, la proxima vuelta sigue con esta
 * OT y no crea otra. El vinculo nace en "error" hasta que se copian los adjuntos.
 */
async function crearOt(
  t: TareaAsana,
  leida: TareaLeida,
  lectura: LecturaAsana,
  base: { gid: string; nombre: string; ubicacion: string; modificadaEn: Date },
  usuarioId: number,
): Promise<{ id: number; numero: string; aviso: string | null }> {
  const ahora = new Date();
  let ubicacion = leida.ubicacion;
  let aviso: string | null = null;
  // Una OT sin metros por bobina no puede estar en produccion: entra pendiente y se avisa.
  if (ubicacion.tipo === "sector" && !usaBobinas(lectura.datos)) {
    aviso = `en Asana está en ${ETIQUETA_SECTOR[ubicacion.sector]} pero faltan los metros por bobina: quedó pendiente`;
    ubicacion = { tipo: "pendiente" };
  }
  if (ubicacion.tipo === "sector" && !etapasNuevas(lectura.datos).some((e) => e.sector === (ubicacion as { sector: Sector }).sector)) {
    aviso = `en Asana está en ${ETIQUETA_SECTOR[ubicacion.sector]} pero la OT no tiene ese sector: quedó pendiente`;
    ubicacion = { tipo: "pendiente" };
  }
  const estadoOt = ubicacion.tipo === "admin" ? "terminada" : ubicacion.tipo === "pendiente" ? "pendiente" : "en_produccion";
  const etapas = filasEtapas(lectura.datos, ubicacion, ahora);
  const calculo = calcularOt(lectura.datos);
  const delTitulo = numeroDeTarea(leida.titulo, leida.pdf, t.creada);
  const manual = columnaManual(ubicacion, lectura.datos);

  for (let intento = 0; intento < 3; intento++) {
    try {
      return await db.transaction(async (tx) => {
        const cliente = await clienteDeTarea(leida, lectura.numeroCliente, tx);
        let numero = delTitulo;
        let renumerada = false;
        if (!numero || (await tx.select({ id: ordenesTrabajo.id }).from(ordenesTrabajo).where(eq(ordenesTrabajo.numero, numero))).length > 0) {
          const prefijo = numero ? numero.slice(0, 7) : prefijoMes(new Date(t.creada));
          const delMes = await tx.select({ numero: ordenesTrabajo.numero }).from(ordenesTrabajo).where(like(ordenesTrabajo.numero, `${prefijo}-%`));
          renumerada = Boolean(numero);
          numero = siguienteNumero(prefijo, ultimoNumero(delMes.map((x) => x.numero)));
        }
        const extrusora = etapas.some((e) => e.sector === "extrusion" && e.estado === "pendiente") ? await extrusoraDe(lectura.datos, tx) : null;
        const [o] = await tx
          .insert(ordenesTrabajo)
          .values({
            numero,
            clienteId: cliente.id,
            creadoPor: usuarioId,
            estado: estadoOt,
            oc: lectura.oc,
            trabajo: lectura.trabajo || lectura.datos.descripcionMaterial || "OT de Asana",
            codigoInterno: lectura.codigo,
            fechaEntrega: lectura.entrega,
            datos: lectura.datos,
            calculo,
            estadoAdmin: ubicacion.tipo === "admin" ? ubicacion.estadoAdmin : null,
            columnasTablero: manual?.columna ? { [manual.sector]: manual.columna } : null,
            creadoEn: new Date(t.creada),
          })
          .returning({ id: ordenesTrabajo.id });
        if (etapas.length) {
          await tx.insert(otEtapas).values(etapas.map((e) => ({ ...e, ordenId: o.id, maquinaId: e.sector === "extrusion" && e.estado === "pendiente" ? extrusora : null })));
        }
        const extras = [renumerada ? `en Asana era ${delTitulo}, ya usado` : "", cliente.nuevo ? "cliente nuevo" : "", aviso ?? ""].filter(Boolean);
        await registrarHistorial(tx, {
          entidad: "ot",
          entidadId: o.id,
          accion: "crear",
          usuarioId,
          resumen: `Creada desde Asana: ${t.nombre.slice(0, 140)} (${lectura.ubicacion})${extras.length ? ` · ${extras.join(" · ")}` : ""}`.slice(0, 500),
        });
        const avisoFinal = [aviso, renumerada ? `se numeró ${numero} porque ${delTitulo} ya existía` : ""].filter(Boolean).join("; ") || null;
        const vinculo = { ...base, ordenId: o.id, lectura, adjuntos: [], estado: "error", mensaje: textoSinCopiar(avisoFinal, "todos"), sincronizadaEn: ahora };
        const filas = await tx
          .insert(asanaTareas)
          .values(vinculo)
          .onConflictDoUpdate({ target: asanaTareas.gid, set: vinculo, setWhere: isNull(asanaTareas.ordenId) })
          .returning({ gid: asanaTareas.gid });
        if (!filas.length) throw new Error("la tarea ya tiene una OT");
        return { id: o.id, numero, aviso: avisoFinal };
      });
    } catch (e) {
      if (!esViolacionUnica(e) || intento === 2) throw e;
    }
  }
  throw new Error("no se pudo numerar la OT");
}

// --- Cambios -----------------------------------------------------------------

async function arrancoEnTablet(ordenId: number): Promise<boolean> {
  const [tramo] = await db.select({ id: otTramos.id }).from(otTramos).innerJoin(otEtapas, eq(otTramos.etapaId, otEtapas.id)).where(eq(otEtapas.ordenId, ordenId)).limit(1);
  if (tramo) return true;
  const [bobina] = await db.select({ id: otBobinas.id }).from(otBobinas).where(eq(otBobinas.ordenId, ordenId)).limit(1);
  return Boolean(bobina);
}

async function actualizarOt(
  ordenId: number,
  antes: LecturaAsana | null,
  ahora: LecturaAsana,
  leida: TareaLeida,
  t: TareaAsana,
  usuarioId: number,
): Promise<{ numero: string; cambio: boolean; aviso: string | null }> {
  const [o] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, ordenId));
  if (!o) throw new Error("la OT vinculada ya no existe");
  // Sin lectura anterior (no deberia pasar): se toma la de ahora como base y no se copia nada.
  const previa = antes ?? ahora;
  const arranco = await arrancoEnTablet(ordenId);
  const avisos: string[] = [];
  let cambio = false;

  // 1. Datos
  const campos = camposCambiados(previa.datos, ahora.datos);
  const cabecera = {
    fechaEntrega: previa.entrega !== ahora.entrega ? ahora.entrega : o.fechaEntrega,
    codigoInterno: previa.codigo !== ahora.codigo ? ahora.codigo : o.codigoInterno,
    oc: previa.oc !== ahora.oc ? ahora.oc : o.oc,
    trabajo: previa.trabajo !== ahora.trabajo ? ahora.trabajo : o.trabajo,
  };
  const nuevos = campos.length ? otDatosSchema.safeParse(aplicarCambios(o.datos, previa.datos, ahora.datos)) : null;
  if (nuevos && !nuevos.success) avisos.push("los datos nuevos de Asana no son válidos y no se copiaron");
  const datos = nuevos?.success ? nuevos.data : o.datos;
  const otAntes = { cliente: "", oc: o.oc, trabajo: o.trabajo, codigoInterno: o.codigoInterno, fechaEntrega: o.fechaEntrega, datos: o.datos };
  const otDespues = { cliente: "", ...cabecera, datos };
  const cambios: CambioHistorial[] = cambiosOt(otAntes, otDespues);

  if (cambios.length && arranco) {
    avisos.push(`Asana cambió ${cambios.length} ${cambios.length === 1 ? "dato" : "datos"} pero la OT ya arrancó en la tablet: no se copiaron`);
    await registrarHistorial(db, { entidad: "ot", entidadId: ordenId, accion: "editar", usuarioId, resumen: "Cambios en Asana sin copiar (la OT ya arrancó en la tablet)", cambios });
  } else if (cambios.length) {
    await db.transaction(async (tx) => {
      const filas = await tx
        .update(ordenesTrabajo)
        .set({ ...cabecera, datos, calculo: calcularOt(datos), actualizadoEn: new Date() })
        .where(and(eq(ordenesTrabajo.id, ordenId), eq(ordenesTrabajo.estado, o.estado), sql`${ordenesTrabajo.datos} = ${JSON.stringify(o.datos)}::jsonb`))
        .returning({ id: ordenesTrabajo.id });
      if (!filas.length) throw new Error("la OT cambió mientras se sincronizaba; se reintenta en la próxima vuelta");
      if (o.estado === "en_produccion") {
        const existentes = await tx.select({ sector: otEtapas.sector, estado: otEtapas.estado }).from(otEtapas).where(eq(otEtapas.ordenId, ordenId));
        const dif = diferenciaEtapas(existentes, datos);
        if (dif.crear.length) await tx.insert(otEtapas).values(dif.crear.map((e) => ({ ...e, ordenId })));
        if (dif.borrar.length) await tx.delete(otEtapas).where(and(eq(otEtapas.ordenId, ordenId), inArray(otEtapas.sector, dif.borrar), eq(otEtapas.estado, "pendiente")));
      }
      await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "editar", usuarioId, resumen: `Cambios desde Asana (${cambios.length})`, cambios });
    });
    cambio = true;
  }

  // 2. Donde esta
  if (previa.ubicacion !== ahora.ubicacion || t.completada) {
    const res = await moverSegunAsana(ordenId, leida.ubicacion, t.completada, arranco, datos, usuarioId, ahora.ubicacion);
    if (res.cambio) cambio = true;
    if (res.aviso) avisos.push(res.aviso);
  }
  return { numero: o.numero, cambio, aviso: avisos.join("; ") || null };
}

/** Cambia la OT solo si sigue en el estado que se leyo; si no (p. ej. la cancelaron recien), deshace todo y se reintenta. */
async function actualizarSiSigue(tx: Tx, ordenId: number, previo: EstadoOt, set: Partial<typeof ordenesTrabajo.$inferInsert>) {
  const filas = await tx
    .update(ordenesTrabajo)
    .set(set)
    .where(and(eq(ordenesTrabajo.id, ordenId), eq(ordenesTrabajo.estado, previo)))
    .returning({ id: ordenesTrabajo.id });
  if (!filas.length) throw new Error("la OT cambió mientras se sincronizaba; se reintenta en la próxima vuelta");
}

async function moverSegunAsana(
  ordenId: number,
  ubicacion: Ubicacion,
  completada: boolean,
  arranco: boolean,
  datos: OtDatos,
  usuarioId: number,
  texto: string,
): Promise<{ cambio: boolean; aviso: string | null }> {
  const [o] = await db.select({ estado: ordenesTrabajo.estado, estadoAdmin: ordenesTrabajo.estadoAdmin, columnas: ordenesTrabajo.columnasTablero }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, ordenId));
  const etapas = await db.select().from(otEtapas).where(eq(otEtapas.ordenId, ordenId));
  const ahora = new Date();
  // La cancelaron en el sistema: Asana no la revive.
  if (o.estado === "cancelada") return { cambio: false, aviso: `en Asana está en ${texto}${completada ? " (completada)" : ""} pero en el sistema está cancelada: no se tocó` };
  const destinoAdmin: EstadoAdmin | null = ubicacion.tipo === "admin" ? ubicacion.estadoAdmin : completada ? "finalizado" : null;

  // Administracion
  if (destinoAdmin) {
    if (o.estado === "terminada") {
      if ((o.estadoAdmin ?? "terminado") === destinoAdmin) return { cambio: false, aviso: null };
      await db.transaction(async (tx) => {
        await actualizarSiSigue(tx, ordenId, o.estado, { estadoAdmin: destinoAdmin === "terminado" ? null : destinoAdmin, actualizadoEn: ahora });
        await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "estado", usuarioId, resumen: `Movida desde Asana a «${ETIQUETA_ESTADO_ADMIN[destinoAdmin]}»` });
      });
      return { cambio: true, aviso: null };
    }
    if (arranco) return { cambio: false, aviso: `en Asana pasó a Administración (${texto}) pero en la tablet no está terminada` };
    await db.transaction(async (tx) => {
      if (etapas.length === 0) {
        const filas = filasEtapas(datos, { tipo: "admin", estadoAdmin: destinoAdmin }, ahora);
        if (filas.length) await tx.insert(otEtapas).values(filas.map((e) => ({ ...e, ordenId })));
      } else {
        await tx.update(otEtapas).set({ estado: "terminada", iniciadaEn: sql`coalesce(${otEtapas.iniciadaEn}, now())`, ultimoInicioEn: null, terminadaEn: ahora }).where(eq(otEtapas.ordenId, ordenId));
      }
      await actualizarSiSigue(tx, ordenId, o.estado, { estado: "terminada", estadoAdmin: destinoAdmin === "terminado" ? null : destinoAdmin, actualizadoEn: ahora });
      await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "estado", usuarioId, resumen: `Terminada desde Asana: «${ETIQUETA_ESTADO_ADMIN[destinoAdmin]}»` });
    });
    return { cambio: true, aviso: null };
  }

  // Pendiente revision
  if (ubicacion.tipo === "pendiente") {
    if (o.estado === "pendiente") return { cambio: false, aviso: null };
    if (o.estado !== "en_produccion" || arranco || etapas.some((e) => e.estado !== "pendiente")) return { cambio: false, aviso: `en Asana volvió a «Pendiente revisión»; en el sistema sigue ${o.estado === "terminada" ? "terminada" : "en producción"}` };
    await db.transaction(async (tx) => {
      await tx.delete(otEtapas).where(eq(otEtapas.ordenId, ordenId));
      await actualizarSiSigue(tx, ordenId, o.estado, { estado: "pendiente", actualizadoEn: ahora });
      await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "produccion", usuarioId, resumen: "Volvió a pendiente desde Asana" });
    });
    return { cambio: true, aviso: null };
  }
  if (ubicacion.tipo !== "sector") return { cambio: false, aviso: null };

  // Un sector
  const actual = o.estado === "en_produccion" ? sectorActual(etapas) : null;
  let cambio = false;
  if (actual !== ubicacion.sector) {
    if (o.estado === "terminada") return { cambio: false, aviso: `en Asana está en ${ETIQUETA_SECTOR[ubicacion.sector]} pero en el sistema está ${o.estado}` };
    if (arranco) return { cambio: false, aviso: `en Asana pasó a ${ETIQUETA_SECTOR[ubicacion.sector]}; en la tablet sigue en ${actual ? ETIQUETA_SECTOR[actual] : "otro sector"}` };
    if (!usaBobinas(datos)) return { cambio: false, aviso: `en Asana está en ${ETIQUETA_SECTOR[ubicacion.sector]} pero faltan los metros por bobina para pasarla a producción` };
    const filas = filasEtapas(datos, ubicacion, ahora);
    if (!filas.some((e) => e.sector === ubicacion.sector)) return { cambio: false, aviso: `en Asana está en ${ETIQUETA_SECTOR[ubicacion.sector]} pero la OT no tiene ese sector` };
    await db.transaction(async (tx) => {
      const extrusora = filas.some((e) => e.sector === "extrusion" && e.estado === "pendiente") ? await extrusoraDe(datos, tx) : null;
      await tx.delete(otEtapas).where(eq(otEtapas.ordenId, ordenId));
      await tx.insert(otEtapas).values(filas.map((e) => ({ ...e, ordenId, maquinaId: e.sector === "extrusion" && e.estado === "pendiente" ? extrusora : null })));
      await actualizarSiSigue(tx, ordenId, o.estado, { estado: "en_produccion", actualizadoEn: ahora });
      await registrarHistorial(tx, {
        entidad: "ot",
        entidadId: ordenId,
        accion: "produccion",
        usuarioId,
        resumen: o.estado === "pendiente" ? `Pasó a producción desde Asana (${texto})` : `Movida desde Asana a ${ETIQUETA_SECTOR[ubicacion.sector]}`,
      });
    });
    cambio = true;
  }

  // Columna dentro del sector
  const manual = columnaManual(ubicacion, datos);
  if (manual) {
    const previa = (o.columnas ?? {})[manual.sector] ?? null;
    if (previa !== manual.columna) {
      const columnas = { ...(o.columnas ?? {}) };
      if (manual.columna) columnas[manual.sector] = manual.columna;
      else delete columnas[manual.sector];
      await db.update(ordenesTrabajo).set({ columnasTablero: columnas }).where(eq(ordenesTrabajo.id, ordenId));
      await registrarHistorial(db, { entidad: "ot", entidadId: ordenId, accion: "estado", usuarioId, resumen: `Movida desde Asana a «${ubicacion.seccion}»` });
      cambio = true;
    }
  }
  return { cambio, aviso: null };
}

// --- Adjuntos -------------------------------------------------------------------

type Adjunto = { gid: string; nombre: string; url: string | null };

/**
 * Copia los adjuntos nuevos: PDF, JPG y PNG van a Archivos; la primera imagen, a
 * la muestra si no tiene. Cada uno se anota como copiado en su misma transaccion
 * (no se duplica al reintentar). Uno que falla no frena a los demas: se devuelve.
 */
async function copiarAdjuntos(gidTarea: string, ordenId: number, nuevos: Adjunto[], usuarioId: number): Promise<Adjunto[]> {
  const fallidos: Adjunto[] = [];
  if (nuevos.length === 0) return fallidos;
  const [muestra] = await db.select({ id: otImagenes.id }).from(otImagenes).where(eq(otImagenes.ordenId, ordenId)).limit(1);
  let tieneMuestra = Boolean(muestra);
  for (const a of nuevos) {
    if (!a.url || !/\.(pdf|png|jpe?g)$/i.test(a.nombre)) continue;
    try {
      const bytes = await bajarAdjunto(a.url, ARCHIVO_OT_MAX_BYTES);
      const mime = bytes ? mimeDeContenido(bytes) : null;
      if (!bytes || !mime) continue;
      const datos = Buffer.from(bytes).toString("base64");
      const nombre = a.nombre.slice(0, 120);
      const esMuestra = mime !== "application/pdf" && !tieneMuestra;
      await db.transaction(async (tx) => {
        if (esMuestra) {
          await tx.insert(otImagenes).values({ ordenId, nombre, mime, tamano: bytes.length, datos, creadoPor: usuarioId }).onConflictDoNothing();
          await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "imagen", usuarioId, resumen: `Muestra desde Asana: ${nombre}` });
        } else {
          await tx.insert(otArchivos).values({ ordenId, nombre, mime, tamano: bytes.length, datos, origen: "asana", creadoPor: usuarioId });
          await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "archivo", usuarioId, resumen: `Archivo desde Asana: ${nombre}` });
        }
        await tx.update(asanaTareas).set({ adjuntos: sql`${asanaTareas.adjuntos} || ${JSON.stringify([a.gid])}::jsonb` }).where(eq(asanaTareas.gid, gidTarea));
      });
      if (esMuestra) tieneMuestra = true;
    } catch (e) {
      console.error(`Asana: no se copió el adjunto ${a.gid}`, e);
      fallidos.push(a);
    }
  }
  return fallidos;
}
