/**
 * Reglas de la foto/boceto de la bolsa que se adjunta a la OT. Modulo puro:
 * lo usan la action (servidor) y el formulario (navegador).
 */

/** Tope del archivo. Mas que esto no entra en el PDF ni hace falta en la tablet. */
export const IMAGEN_MAX_BYTES = 4 * 1024 * 1024;

/** Solo JPG y PNG: son los que puede dibujar el PDF (react-pdf no lee WebP ni HEIC). */
export const IMAGEN_MIMES = ["image/jpeg", "image/png"] as const;
export type ImagenMime = (typeof IMAGEN_MIMES)[number];

export const IMAGEN_ACCEPT = "image/jpeg,image/png";

/** Mensaje de error o null si el archivo sirve. */
export function validarImagen(archivo: { type: string; size: number; name: string }): string | null {
  if (archivo.size === 0) return "Elegí una imagen.";
  if (!(IMAGEN_MIMES as readonly string[]).includes(archivo.type)) {
    return "La imagen tiene que ser JPG o PNG. Si es una foto del celular en HEIC, exportala como JPG.";
  }
  if (archivo.size > IMAGEN_MAX_BYTES) {
    return `La imagen pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB; el máximo es ${IMAGEN_MAX_BYTES / 1024 / 1024} MB. Achicala antes de subirla.`;
  }
  return null;
}

/** Formato que entiende el `Image` de react-pdf. */
export function formatoPdf(mime: string): "jpg" | "png" {
  return mime === "image/png" ? "png" : "jpg";
}
