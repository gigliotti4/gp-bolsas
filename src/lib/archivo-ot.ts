/**
 * Reglas de los archivos adjuntos de la OT (el PDF de la OT vieja de Asana, un
 * plano, la orden de compra). Modulo puro: lo usan la action y el formulario.
 */

export const ARCHIVO_OT_MAX_BYTES = 4 * 1024 * 1024;

export const ARCHIVO_OT_MIMES = ["application/pdf", "image/jpeg", "image/png"] as const;
export type ArchivoOtMime = (typeof ARCHIVO_OT_MIMES)[number];

export const ARCHIVO_OT_ACCEPT = ".pdf,application/pdf,image/jpeg,image/png";

/** Mensaje de error o null si el archivo sirve (antes de leerlo). */
export function validarArchivoOt(archivo: { size: number; name: string }): string | null {
  if (archivo.size === 0) return "Elegí un archivo.";
  if (archivo.size > ARCHIVO_OT_MAX_BYTES) {
    return `El archivo pesa ${(archivo.size / 1024 / 1024).toFixed(1)} MB; el máximo es ${ARCHIVO_OT_MAX_BYTES / 1024 / 1024} MB.`;
  }
  return null;
}

/**
 * Tipo real por el contenido, no por la extension ni lo que dice el navegador:
 * asi la ruta nunca sirve como PDF o imagen algo que no lo es. Null = no se acepta.
 */
export function mimeDeContenido(bytes: Uint8Array): ArchivoOtMime | null {
  const empieza = (firma: number[]) => firma.every((b, i) => bytes[i] === b);
  if (empieza([0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  if (empieza([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (empieza([0xff, 0xd8, 0xff])) return "image/jpeg";
  return null;
}

/** Nombre seguro para la cabecera de descarga. */
export function nombreDescarga(nombre: string): string {
  return nombre.replace(/[^\w.-]+/g, "_").slice(0, 120) || "archivo";
}
