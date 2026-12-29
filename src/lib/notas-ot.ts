import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { otNotas, usuarios } from "@/db/schema";

export type NotaOt = { id: number; autorId: number; autor: string; texto: string; creadoEn: Date };

/** Notas de la OT, la mas nueva primero. */
export async function notasDeOrden(ordenId: number): Promise<NotaOt[]> {
  return db
    .select({ id: otNotas.id, autorId: otNotas.autorId, autor: usuarios.nombre, texto: otNotas.texto, creadoEn: otNotas.creadoEn })
    .from(otNotas)
    .innerJoin(usuarios, eq(otNotas.autorId, usuarios.id))
    .where(eq(otNotas.ordenId, ordenId))
    .orderBy(desc(otNotas.id));
}
