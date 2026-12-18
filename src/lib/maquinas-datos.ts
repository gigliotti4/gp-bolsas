import "server-only";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { maquinas, operarios, type Maquina, type Operario } from "@/db/schema";

/** Todas las maquinas (activas e inactivas), en el orden de la planta. Son pocas: se leen enteras. */
export async function listarMaquinas(): Promise<Maquina[]> {
  return db.select().from(maquinas).orderBy(asc(maquinas.orden), asc(maquinas.nombre));
}

/** Todo el personal, activos primero y por nombre. */
export async function listarOperarios(): Promise<Operario[]> {
  return db.select().from(operarios).orderBy(asc(operarios.nombre));
}

/** id -> nombre de todas las maquinas, para mostrar en que maquina se hizo una etapa. */
export async function nombresDeMaquinas(): Promise<Map<number, string>> {
  const filas = await db.select({ id: maquinas.id, nombre: maquinas.nombre }).from(maquinas);
  return new Map(filas.map((f) => [f.id, f.nombre]));
}
