import "server-only";
import { and, desc, eq, isNotNull, or } from "drizzle-orm";
import { db } from "@/db";
import { asanaSincronizacion, asanaTareas, ordenesTrabajo } from "@/db/schema";

export type EstadoAsana = {
  activa: boolean;
  corridaEn: Date | null;
  ok: boolean | null;
  resumen: string | null;
  vinculadas: number;
  avisos: { gid: string; nombre: string; estado: string; mensaje: string; ordenId: number | null; numero: string | null; cuando: Date }[];
};

/** Para la pantalla de Asana y el aviso del tablero. */
export async function estadoAsana(): Promise<EstadoAsana> {
  const [fila] = await db.select().from(asanaSincronizacion).where(eq(asanaSincronizacion.id, 1));
  const n = await db.$count(asanaTareas, isNotNull(asanaTareas.ordenId));
  const avisos = await db
    .select({ gid: asanaTareas.gid, nombre: asanaTareas.nombre, estado: asanaTareas.estado, mensaje: asanaTareas.mensaje, ordenId: asanaTareas.ordenId, numero: ordenesTrabajo.numero, cuando: asanaTareas.sincronizadaEn })
    .from(asanaTareas)
    .leftJoin(ordenesTrabajo, eq(asanaTareas.ordenId, ordenesTrabajo.id))
    .where(or(eq(asanaTareas.estado, "error"), and(eq(asanaTareas.estado, "ok"), isNotNull(asanaTareas.mensaje))))
    .orderBy(desc(asanaTareas.sincronizadaEn))
    .limit(100);
  return {
    activa: process.env.ASANA_SYNC_ACTIVO === "1",
    corridaEn: fila?.corridaEn ?? null,
    ok: fila?.ok ?? null,
    resumen: fila?.resumen ?? null,
    vinculadas: n,
    avisos: avisos.filter((a) => a.mensaje).map((a) => ({ ...a, mensaje: a.mensaje ?? "" })),
  };
}
