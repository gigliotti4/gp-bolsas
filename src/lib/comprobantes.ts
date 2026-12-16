import "server-only";
import { asc, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientes, comprobantes, ordenesTrabajo, presupuestoItems, presupuestos, remitos, usuarios, type Comprobante, type Remito } from "@/db/schema";
import { redondear2 } from "./facturacion";
import { totalesNvPorPresupuesto } from "./notas-venta";
import { polimeroAPagar, totalItems } from "./presupuesto-input";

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
/**
 * Total completo del presupuesto en SQL, con la misma regla que `cargarPresupuesto`:
 * renglones redondeados a centavos mas el polimero si se cobra. Subconsulta
 * correlacionada sobre `presupuestos` (para listados).
 */
export const totalCompletoSql = sql<number>`(
  coalesce((select sum(round((${presupuestoItems.cantidad} * ${presupuestoItems.precio})::numeric, 2)) from ${presupuestoItems} where ${presupuestoItems.presupuestoId} = ${presupuestos.id}), 0)
  + case when ${presupuestos.cobraPolimero}
      then coalesce((select round(sum(coalesce((${presupuestoItems.resultado}->>'polimero')::numeric, 0)), 2) from ${presupuestoItems} where ${presupuestoItems.presupuestoId} = ${presupuestos.id}), 0)
      else 0 end
)::float8`;

export async function aceptadosSinFacturar(): Promise<number> {
  const total = totalCompletoSql;
  const facturado = sql<number>`coalesce((select sum(case when ${comprobantes.tipo} in ('NCA', 'NCB') then -${comprobantes.neto} else ${comprobantes.neto} end) from ${comprobantes} where ${comprobantes.presupuestoId} = ${presupuestos.id}), 0)`;
  const [f] = await db
    .select({ n: sql<number>`count(*)` })
    .from(presupuestos)
    .where(sql`${presupuestos.estado} = 'aceptado' and ${total} > 0 and ${total} - ${facturado} >= 1`);
  return Number(f?.n ?? 0);
}

export type ListoParaFacturar = { id: number; numero: string; cliente: string; aFacturar: number; saldo: number; segunNv: boolean };

/**
 * Presupuestos aceptados con la produccion terminada (todas sus OT vigentes
 * terminadas) y saldo por facturar. El total es el de la nota de venta si hay
 * alguna emitida; si no, el del presupuesto con el polimero.
 */
export async function listosParaFacturar(): Promise<ListoParaFacturar[]> {
  const vigente = sql`${ordenesTrabajo.presupuestoId} = ${presupuestos.id} and ${ordenesTrabajo.estado} <> 'cancelada'`;
  const candidatos = await db
    .select({ id: presupuestos.id, numero: presupuestos.numero, cliente: clientes.razonSocial, cobraPolimero: presupuestos.cobraPolimero })
    .from(presupuestos)
    .innerJoin(clientes, eq(presupuestos.clienteId, clientes.id))
    .where(
      sql`${presupuestos.estado} = 'aceptado'
        and exists (select 1 from ${ordenesTrabajo} where ${vigente})
        and not exists (select 1 from ${ordenesTrabajo} where ${vigente} and ${ordenesTrabajo.estado} <> 'terminada')`,
    )
    .orderBy(asc(presupuestos.id));
  if (candidatos.length === 0) return [];
  const ids = candidatos.map((c) => c.id);
  const [items, nv, facturado] = await Promise.all([
    db
      .select({ presupuestoId: presupuestoItems.presupuestoId, cantidad: presupuestoItems.cantidad, precio: presupuestoItems.precio, resultado: presupuestoItems.resultado })
      .from(presupuestoItems)
      .where(inArray(presupuestoItems.presupuestoId, ids)),
    totalesNvPorPresupuesto(ids),
    facturadoPorPresupuesto(ids),
  ]);
  return candidatos.flatMap((c) => {
    const delPres = items.filter((it) => it.presupuestoId === c.id);
    const totalCompleto = redondear2(totalItems(delPres) + polimeroAPagar(delPres, c.cobraPolimero));
    const aFacturar = nv.get(c.id) ?? totalCompleto;
    const saldo = Math.max(redondear2(aFacturar - (facturado.get(c.id) ?? 0)), 0);
    return saldo >= 1 ? [{ id: c.id, numero: c.numero, cliente: c.cliente, aFacturar, saldo, segunNv: nv.has(c.id) }] : [];
  });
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
