import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { otImagenes } from "@/db/schema";

/** Lo que muestran las pantallas: todo menos el contenido. */
export type ImagenOtResumen = {
  id: number;
  nombre: string;
  mime: string;
  tamano: number;
  creadoEn: Date;
};

export async function imagenDeOrden(ordenId: number): Promise<ImagenOtResumen | null> {
  const [fila] = await db
    .select({
      id: otImagenes.id,
      nombre: otImagenes.nombre,
      mime: otImagenes.mime,
      tamano: otImagenes.tamano,
      creadoEn: otImagenes.creadoEn,
    })
    .from(otImagenes)
    .where(eq(otImagenes.ordenId, ordenId))
    .limit(1);
  return fila ?? null;
}

/** Contenido decodificado, para la ruta de la imagen y el PDF. */
export async function imagenConDatos(ordenId: number): Promise<{ mime: string; nombre: string; datos: Buffer } | null> {
  const [fila] = await db
    .select({ mime: otImagenes.mime, nombre: otImagenes.nombre, datos: otImagenes.datos })
    .from(otImagenes)
    .where(eq(otImagenes.ordenId, ordenId))
    .limit(1);
  if (!fila) return null;
  return { mime: fila.mime, nombre: fila.nombre, datos: Buffer.from(fila.datos, "base64") };
}

/** URL de la imagen; `v` cambia con cada subida para que el navegador no muestre la vieja. */
export function urlImagenOrden(ordenId: number, imagen: ImagenOtResumen): string {
  return `/ordenes/${ordenId}/imagen?v=${imagen.id}-${imagen.creadoEn.getTime()}`;
}
