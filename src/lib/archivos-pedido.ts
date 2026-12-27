import { z } from "zod";

/**
 * Archivos que manda el cotizador del sitio con el pedido: el logo que subio el
 * visitante (el archivo original) y la vista previa de la bolsa con el logo (PNG).
 * Puro: lo usan la ruta publica `/api/cotizador-web` y los tests.
 */

export const TIPOS_ARCHIVO_PEDIDO = ["logo", "vista"] as const;
export type TipoArchivoPedido = (typeof TIPOS_ARCHIVO_PEDIDO)[number];

export const ETIQUETA_ARCHIVO_PEDIDO: Record<TipoArchivoPedido, string> = {
  logo: "Logo del cliente",
  vista: "Bolsa con el logo (vista previa)",
};

export const MAX_BYTES_ARCHIVO: Record<TipoArchivoPedido, number> = {
  logo: 4 * 1024 * 1024,
  vista: 1536 * 1024,
};

/** Tope del cuerpo de un pedido con archivos (en base64): por debajo de los 10 MB que el proxy de Next guarda en memoria. */
export const TAMANIO_MAXIMO_CON_ARCHIVOS = 8 * 1024 * 1024;

/** Entre todos los pedidos, cuanto se acepta guardar en archivos por dia (si se pasa, el pedido entra sin archivos). */
export const MAX_BYTES_ARCHIVOS_DIA = 200 * 1024 * 1024;

export type MimeArchivo = "image/png" | "image/jpeg" | "image/webp" | "image/svg+xml";

const MIMES_PERMITIDOS: Record<TipoArchivoPedido, readonly MimeArchivo[]> = {
  logo: ["image/png", "image/jpeg", "image/webp", "image/svg+xml"],
  vista: ["image/png", "image/jpeg", "image/webp"],
};

export const EXTENSION: Record<MimeArchivo, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};

export const archivosPedidoSchema = z
  .object({
    logo: z.object({ nombre: z.string().max(255).optional(), datos: z.string() }).optional(),
    vista: z.object({ datos: z.string(), detalle: z.string().max(300).optional() }).optional(),
  })
  .optional();

export type ArchivoPedido = {
  tipo: TipoArchivoPedido;
  nombre: string;
  mime: MimeArchivo;
  bytes: Uint8Array;
  detalle: string | null;
};

/** Que es de verdad el contenido (no lo que dice la extension): PNG, JPG, WEBP o SVG; si no, null. */
export function mimeDeContenido(b: Uint8Array): MimeArchivo | null {
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "image/webp";
  const inicio = new TextDecoder("utf-8", { fatal: false }).decode(b.slice(0, 4096)).replace(/^\uFEFF/, "");
  if (/^\s*(<\?xml[^>]*\?>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(inicio)) return "image/svg+xml";
  return null;
}

/** Nombre para guardar y descargar: sin carpetas ni caracteres raros, con la extension de lo que es. */
export function nombreArchivo(nombre: string | undefined, mime: MimeArchivo, tipo: TipoArchivoPedido): string {
  const base = (nombre ?? "")
    .split(/[\\/]/)
    .pop()!
    .replace(/\.[a-z0-9]{1,5}$/i, "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 60);
  return `${base || (tipo === "logo" ? "logo" : "bolsa-con-logo")}.${EXTENSION[mime]}`;
}

function leerDataUrl(texto: string): Uint8Array | null {
  const m = /^data:[a-z0-9.+/-]+;base64,([A-Za-z0-9+/]+={0,2})$/i.exec(texto.trim());
  if (!m) return null;
  return Uint8Array.from(Buffer.from(m[1], "base64"));
}

/**
 * Valida lo que mando el sitio: cada archivo como data URL en base64, del tipo que
 * corresponde (por contenido) y sin pasarse del tope. Un error se contesta al visitante.
 */
export function leerArchivosPedido(entrada: unknown): { ok: true; archivos: ArchivoPedido[] } | { ok: false; error: string } {
  const r = archivosPedidoSchema.safeParse(entrada);
  if (!r.success) return { ok: false, error: "No pudimos leer los archivos del pedido." };
  const archivos: ArchivoPedido[] = [];
  for (const tipo of TIPOS_ARCHIVO_PEDIDO) {
    const a = r.data?.[tipo];
    if (!a) continue;
    // El base64 ocupa 4/3 de los bytes: se descarta antes de decodificar algo enorme.
    if (a.datos.length > (MAX_BYTES_ARCHIVO[tipo] * 4) / 3 + 100) return { ok: false, error: `El archivo (${ETIQUETA_ARCHIVO_PEDIDO[tipo].toLowerCase()}) pesa demasiado.` };
    const bytes = leerDataUrl(a.datos);
    if (!bytes || bytes.length === 0) return { ok: false, error: "No pudimos leer los archivos del pedido." };
    if (bytes.length > MAX_BYTES_ARCHIVO[tipo]) return { ok: false, error: `El archivo (${ETIQUETA_ARCHIVO_PEDIDO[tipo].toLowerCase()}) pesa demasiado.` };
    const mime = mimeDeContenido(bytes);
    if (!mime || !MIMES_PERMITIDOS[tipo].includes(mime)) {
      return { ok: false, error: tipo === "logo" ? "El logo tiene que ser una imagen PNG, JPG, WEBP o SVG." : "No pudimos leer la vista previa de la bolsa." };
    }
    const detalle = "detalle" in a && a.detalle?.trim() ? a.detalle.trim() : null;
    archivos.push({ tipo, nombre: nombreArchivo("nombre" in a ? a.nombre : undefined, mime, tipo), mime, bytes, detalle });
  }
  return { ok: true, archivos };
}

/** Peso legible para la bandeja ("850 KB", "1,2 MB"). */
export function pesoLegible(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
}
