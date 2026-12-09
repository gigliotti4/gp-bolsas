import "server-only";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { comprobantes, presupuestoItems, presupuestos, remitos, usuarios, type Comprobante, type Remito } from "@/db/schema";

export type ComprobanteConUsuario = Comprobante & { usuario: string };

/** Comprobantes del presupuesto, el mas nuevo primero. */
export async function comprobantesDePresupuesto(presupuestoId: number): Promise<ComprobanteConUsuario[]> {
  const filas = await db
    .select({ c: comprobantes, usuario: usuarios.nombre })
    .from(comprobantes)
    .innerJoin(usuarios, eq(comprobantes.creadoPor, usuarios.id))
    .where(eq(comprobantes.presupuestoId, presupuestoId))
    .orderBy(desc(comprobantes.fecha), desc(comprobantes.id));
  return filas.map((f) => ({ ...f.c, usuario: f.usuario }));
}

/** Neto facturado con signo (notas de credito restan) por presupuesto. Sin fila = 0. */
const netoConSigno = sql<number>`coalesce(sum(case when ${comprobantes.tipo} in ('NCA', 'NCB') then -${comprobantes.neto} else ${comprobantes.neto} end), 0)`;

export async function facturadoPorPresupuesto(ids: number[]): Promise<Map<number, number>> {
  if (ids.length === 0) return new Map();
  const filas = await db
    .select({ presupuestoId: comprobantes.presupuestoId, neto: netoConSigno })
    .from(comprobantes)
    .where(inArray(comprobantes.presupuestoId, ids))
    .groupBy(comprobantes.presupuestoId);
  return new Map(filas.map((f) => [f.presupuestoId, Number(f.neto)]));
}

/** Punto de venta del ultimo comprobante cargado, para precargar el formulario. */
export async function ultimoPuntoVenta(): Promise<number | null> {
  const [f] = await db.select({ pv: comprobantes.puntoVenta }).from(comprobantes).orderBy(desc(comprobantes.id)).limit(1);
  return f?.pv ?? null;
}

/** Presupuestos aceptados con total y saldo a facturar de al menos $1 (tarjeta del inicio). */
export async function aceptadosSinFacturar(): Promise<number> {
  const total = sql<number>`coalesce((select sum(${presupuestoItems.cantidad} * ${presupuestoItems.precio}) from ${presupuestoItems} where ${presupuestoItems.presupuestoId} = ${presupuestos.id}), 0)`;
  const facturado = sql<number>`coalesce((select sum(case when ${comprobantes.tipo} in ('NCA', 'NCB') then -${comprobantes.neto} else ${comprobantes.neto} end) from ${comprobantes} where ${comprobantes.presupuestoId} = ${presupuestos.id}), 0)`;
  const [f] = await db
    .select({ n: sql<number>`count(*)` })
    .from(presupuestos)
    .where(sql`${presupuestos.estado} = 'aceptado' and ${total} > 0 and ${total} - ${facturado} >= 1`);
  return Number(f?.n ?? 0);
}

export type RemitoConUsuario = Remito & { usuario: string };

/** Remitos de la OT, el mas nuevo primero. */
export async function remitosDeOrden(ordenId: number): Promise<RemitoConUsuario[]> {
  const filas = await db
    .select({ r: remitos, usuario: usuarios.nombre })
    .from(remitos)
    .innerJoin(usuarios, eq(remitos.creadoPor, usuarios.id))
    .where(eq(remitos.ordenId, ordenId))
    .orderBy(desc(remitos.fecha), desc(remitos.id));
  return filas.map((f) => ({ ...f.r, usuario: f.usuario }));
}

export type EntregadoResumen = { cantidad: number | null; kg: number | null; bultos: number | null }[];

/** Remitos por OT (solo lo necesario para `resumenRemitos`). */
export async function remitosPorOrden(ids: number[]): Promise<Map<number, EntregadoResumen>> {
  const mapa = new Map<number, EntregadoResumen>();
  if (ids.length === 0) return mapa;
  const filas = await db
    .select({ ordenId: remitos.ordenId, cantidad: remitos.cantidad, kg: remitos.kg, bultos: remitos.bultos })
    .from(remitos)
    .where(inArray(remitos.ordenId, ids));
  for (const f of filas) {
    const lista = mapa.get(f.ordenId) ?? [];
    lista.push({ cantidad: f.cantidad, kg: f.kg, bultos: f.bultos });
    mapa.set(f.ordenId, lista);
  }
  return mapa;
}

/** Otras OT que ya tienen un remito con ese numero (aviso de posible tipeo repetido). */
export async function ordenesConRemito(numero: string, exceptoOrdenId: number): Promise<string[]> {
  const filas = await db
    .select({ numero: sql<string>`(select numero from ordenes_trabajo where id = ${remitos.ordenId})` })
    .from(remitos)
    .where(sql`${remitos.numero} = ${numero} and ${remitos.ordenId} <> ${exceptoOrdenId}`)
    .limit(5);
  return filas.map((f) => f.numero);
}
