import "server-only";
import { and, asc, count, desc, eq, inArray, lt, max, ne, notIlike } from "drizzle-orm";
import { db } from "@/db";
import { asanaTareas, clientes, historial, ordenesTrabajo, otBobinas, otEtapas, otNotas, otTramos, remitos, usuarios } from "@/db/schema";
import { EMAIL_USUARIO_ASANA } from "./asana/sincronizar";
import { etapasDeOrdenes } from "./produccion";

const ABIERTAS = ["pendiente", "en_produccion"] as const;
const vencidas = (hoy: string) => and(inArray(ordenesTrabajo.estado, [...ABIERTAS]), lt(ordenesTrabajo.fechaEntrega, hoy));

export async function cantidadVencidas(hoy: string): Promise<number> {
  const [r] = await db.select({ n: count() }).from(ordenesTrabajo).where(vencidas(hoy));
  return r.n;
}

/** Las OT vencidas todavia abiertas, con lo que ayuda a decidir: avance, ultima actividad, remitos y donde esta en Asana. */
export async function ordenesVencidas(hoy: string) {
  const ots = await db
    .select({
      id: ordenesTrabajo.id,
      numero: ordenesTrabajo.numero,
      cliente: clientes.razonSocial,
      trabajo: ordenesTrabajo.trabajo,
      estado: ordenesTrabajo.estado,
      fechaEntrega: ordenesTrabajo.fechaEntrega,
      creadoEn: ordenesTrabajo.creadoEn,
    })
    .from(ordenesTrabajo)
    .innerJoin(clientes, eq(ordenesTrabajo.clienteId, clientes.id))
    .where(vencidas(hoy))
    .orderBy(asc(ordenesTrabajo.fechaEntrega), asc(ordenesTrabajo.numero));
  const ids = ots.map((o) => o.id);
  if (ids.length === 0) return [];

  const deOt = and(eq(historial.entidad, "ot"), inArray(historial.entidadId, ids));
  const [etapas, enHistorial, enTramos, enBobinas, enNotas, conRemito, asana, revisiones] = await Promise.all([
    etapasDeOrdenes(ids),
    // Lo que hizo una persona: ni la carga inicial, ni la importacion de Asana y sus correcciones, ni lo que copia la sincronizacion.
    db
      .select({ id: historial.entidadId, en: max(historial.creadoEn) })
      .from(historial)
      .innerJoin(usuarios, eq(historial.usuarioId, usuarios.id))
      .where(and(deOt, ne(historial.accion, "crear"), notIlike(historial.resumen, "%asana%"), ne(usuarios.email, EMAIL_USUARIO_ASANA)))
      .groupBy(historial.entidadId),
    db
      .select({ id: otEtapas.ordenId, inicio: max(otTramos.inicio), fin: max(otTramos.fin) })
      .from(otTramos)
      .innerJoin(otEtapas, eq(otTramos.etapaId, otEtapas.id))
      .where(inArray(otEtapas.ordenId, ids))
      .groupBy(otEtapas.ordenId),
    db.select({ id: otBobinas.ordenId, en: max(otBobinas.extruidaEn) }).from(otBobinas).where(inArray(otBobinas.ordenId, ids)).groupBy(otBobinas.ordenId),
    db.select({ id: otNotas.ordenId, en: max(otNotas.creadoEn) }).from(otNotas).where(inArray(otNotas.ordenId, ids)).groupBy(otNotas.ordenId),
    db.select({ id: remitos.ordenId, numero: remitos.numero, fecha: remitos.fecha }).from(remitos).where(inArray(remitos.ordenId, ids)).orderBy(asc(remitos.fecha)),
    db.select({ id: asanaTareas.ordenId, ubicacion: asanaTareas.ubicacion, mensaje: asanaTareas.mensaje }).from(asanaTareas).where(inArray(asanaTareas.ordenId, ids)),
    db
      .select({ id: historial.entidadId, en: historial.creadoEn, usuario: usuarios.nombre, resumen: historial.resumen })
      .from(historial)
      .leftJoin(usuarios, eq(historial.usuarioId, usuarios.id))
      .where(and(deOt, eq(historial.accion, "conciliacion")))
      .orderBy(desc(historial.creadoEn)),
  ]);

  return ots.map((o) => {
    const fechas = [
      ...enHistorial.filter((x) => x.id === o.id).map((x) => x.en),
      ...enTramos.filter((x) => x.id === o.id).flatMap((x) => [x.inicio, x.fin]),
      ...enBobinas.filter((x) => x.id === o.id).map((x) => x.en),
      ...enNotas.filter((x) => x.id === o.id).map((x) => x.en),
    ].filter((f): f is Date => f !== null);
    return {
      ...o,
      etapas: etapas.get(o.id) ?? [],
      /** Null: nadie la toco desde que se cargo. */
      ultimaActividad: fechas.length > 0 ? new Date(Math.max(...fechas.map((f) => f.getTime()))) : null,
      remitos: conRemito.filter((r) => r.id === o.id),
      asana: asana.find((a) => a.id === o.id) ?? null,
      revision: revisiones.find((r) => r.id === o.id) ?? null,
    };
  });
}
export type OtVencida = Awaited<ReturnType<typeof ordenesVencidas>>[number];
