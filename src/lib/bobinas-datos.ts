import "server-only";
import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { otBobinas, usuarios, type OtBobina } from "@/db/schema";
import { resumenBobinas, type ResumenBobinas } from "./ot/bobinas";

export type BobinaConNombres = OtBobina & { extruyo: string | null };

/** Bobinas de una OT en orden, con quien las extruyo. */
export async function bobinasDeOrden(ordenId: number): Promise<BobinaConNombres[]> {
  const filas = await db
    .select({ b: otBobinas, extruyo: usuarios.nombre })
    .from(otBobinas)
    .leftJoin(usuarios, eq(otBobinas.extruidaPor, usuarios.id))
    .where(eq(otBobinas.ordenId, ordenId))
    .orderBy(asc(otBobinas.numero));
  return filas.map((f) => ({ ...f.b, extruyo: f.extruyo }));
}

/** Las bobinas de varias OT, sin nombres. */
export async function bobinasDeOrdenes(ordenIds: number[]): Promise<OtBobina[]> {
  if (ordenIds.length === 0) return [];
  return db.select().from(otBobinas).where(inArray(otBobinas.ordenId, [...new Set(ordenIds)]));
}

/** Cuantas bobinas lleva cada OT (extruidas, impresas, consumidas). */
export async function resumenesBobinas(ordenIds: number[], cargadas?: OtBobina[]): Promise<Map<number, ResumenBobinas>> {
  const m = new Map<number, ResumenBobinas>();
  if (ordenIds.length === 0) return m;
  const filas = cargadas ?? (await bobinasDeOrdenes(ordenIds));
  for (const id of new Set(filas.map((f) => f.ordenId))) {
    m.set(id, resumenBobinas(filas.filter((f) => f.ordenId === id)));
  }
  return m;
}

/** Las bobinas listas para el panel del navegador (fechas en texto). */
export function bobinasParaPanel(bobinas: BobinaConNombres[]) {
  return bobinas.map((b) => ({
    id: b.id,
    numero: b.numero,
    metros: b.metros,
    kg: b.kg,
    extruidaEn: b.extruidaEn.toISOString(),
    extruyo: b.extruyo,
    extrusionTramoId: b.extrusionTramoId,
    impresaEn: b.impresaEn?.toISOString() ?? null,
    impresionTramoId: b.impresionTramoId,
    consumidaEn: b.consumidaEn?.toISOString() ?? null,
    confeccionTramoId: b.confeccionTramoId,
  }));
}
