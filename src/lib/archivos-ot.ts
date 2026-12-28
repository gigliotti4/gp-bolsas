import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { otArchivos } from "@/db/schema";

/** Lo que muestran las pantallas: todo menos el contenido. */
export type ArchivoOtResumen = {
  id: number;
  nombre: string;
  mime: string;
  tamano: number;
  origen: string | null;
  creadoEn: Date;
};

export async function archivosDeOrden(ordenId: number): Promise<ArchivoOtResumen[]> {
  return db
    .select({
      id: otArchivos.id,
      nombre: otArchivos.nombre,
      mime: otArchivos.mime,
      tamano: otArchivos.tamano,
      origen: otArchivos.origen,
      creadoEn: otArchivos.creadoEn,
    })
    .from(otArchivos)
    .where(eq(otArchivos.ordenId, ordenId))
    .orderBy(asc(otArchivos.creadoEn), asc(otArchivos.id));
}

/** Contenido decodificado, para la ruta que lo sirve. */
export async function archivoConDatos(ordenId: number, archivoId: number): Promise<{ mime: string; nombre: string; datos: Buffer } | null> {
  const [fila] = await db
    .select({ mime: otArchivos.mime, nombre: otArchivos.nombre, datos: otArchivos.datos })
    .from(otArchivos)
    .where(and(eq(otArchivos.id, archivoId), eq(otArchivos.ordenId, ordenId)))
    .limit(1);
  if (!fila) return null;
  return { mime: fila.mime, nombre: fila.nombre, datos: Buffer.from(fila.datos, "base64") };
}
