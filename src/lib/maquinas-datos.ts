import "server-only";
import { asc, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { maquinas, usuarios, type Maquina } from "@/db/schema";
import type { OperarioMinimo } from "./maquinas";

/** Todas las maquinas (activas e inactivas), en el orden de la planta. Son pocas: se leen enteras. */
export async function listarMaquinas(): Promise<Maquina[]> {
  return db.select().from(maquinas).orderBy(asc(maquinas.orden), asc(maquinas.nombre));
}

/** Personal de planta: los usuarios con sector (activos e inactivos), por nombre. */
export async function listarOperarios(): Promise<OperarioMinimo[]> {
  return db
    .select({ id: usuarios.id, nombre: usuarios.nombre, sector: usuarios.sector, activo: usuarios.activo })
    .from(usuarios)
    .where(isNotNull(usuarios.sector))
    .orderBy(asc(usuarios.nombre));
}

/** id -> nombre de todas las maquinas, para mostrar en que maquina se hizo una etapa. */
export async function nombresDeMaquinas(): Promise<Map<number, string>> {
  const filas = await db.select({ id: maquinas.id, nombre: maquinas.nombre }).from(maquinas);
  return new Map(filas.map((f) => [f.id, f.nombre]));
}
