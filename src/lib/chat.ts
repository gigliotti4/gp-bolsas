/**
 * Chat interno entre los usuarios del sistema: una sala general y mensajes directos.
 * Puro: lo comparten las rutas `/api/chat`, las actions y la pantalla.
 */

/** Conversacion con todos. Las directas se identifican con el id del otro usuario. */
export const SALA_GENERAL = 0;
export const MAX_TEXTO_CHAT = 2000;
export const MENSAJES_POR_PAGINA = 50;
/** Cada cuanto se piden los mensajes de la conversacion abierta. */
export const INTERVALO_CHAT_MS = 2_500;
/** Cada cuanto se pregunta, en todas las pantallas, si hay mensajes sin leer. */
export const INTERVALO_RESUMEN_CHAT_MS = 5_000;

export type MensajeChat = { id: number; autorId: number; autor: string; texto: string; creadoEn: string };

export type ConversacionChat = {
  con: number;
  nombre: string;
  /** Rol o sector del usuario. */
  detalle: string;
  /** Un usuario dado de baja: se lee lo viejo pero no se le escribe. */
  activo: boolean;
  sinLeer: number;
  ultimo: MensajeChat | null;
};

export type ResumenChat = { yo: number; conversaciones: ConversacionChat[] };
export type PaginaChat = { mensajes: MensajeChat[]; hayMas: boolean };

/** Id de conversacion (0 = general) o de mensaje que llega en la URL o en una action; null si no sirve. */
export function leerIdChat(valor: unknown): number | null {
  const n = typeof valor === "string" && /^\d{1,10}$/.test(valor) ? Number(valor) : valor;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 2_147_483_647 ? n : null;
}

/** Texto listo para guardar, o null si quedo vacio o es demasiado largo. */
export function limpiarTextoChat(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  // Postgres no admite el caracter nulo en un text.
  const texto = valor.replaceAll("\u0000", "").replace(/\r\n?/g, "\n").trim();
  return texto && texto.length <= MAX_TEXTO_CHAT ? texto : null;
}

/** Junta los mensajes que ya estaban con los recien pedidos, sin repetir y en orden. */
export function unirMensajes(actuales: MensajeChat[], nuevos: MensajeChat[]): MensajeChat[] {
  const porId = new Map(actuales.map((m) => [m.id, m]));
  const faltan = nuevos.filter((m) => !porId.has(m.id));
  if (faltan.length === 0) return actuales;
  return [...actuales, ...faltan].sort((a, b) => a.id - b.id);
}

/**
 * Actualiza la conversacion abierta con la ultima pagina. Si entre medio llego mas de una pagina
 * (la pestaña estuvo dormida), empieza de nuevo desde ahi: unirlas dejaria un hueco sin que se note.
 */
export function actualizarMensajes(actuales: MensajeChat[] | null, p: PaginaChat): { mensajes: MensajeChat[]; reinicio: boolean } {
  const ultimo = actuales?.at(-1)?.id;
  const reinicio = ultimo === undefined || (p.hayMas && p.mensajes.length > 0 && p.mensajes[0].id > ultimo);
  return { mensajes: reinicio ? p.mensajes : unirMensajes(actuales ?? [], p.mensajes), reinicio };
}

export function totalSinLeer(conversaciones: ConversacionChat[]): number {
  return conversaciones.reduce((n, c) => n + c.sinLeer, 0);
}

/** Sala general primero, despues las charlas por la mas reciente y al final el resto por nombre. */
export function ordenarConversaciones(lista: ConversacionChat[]): ConversacionChat[] {
  return [...lista].sort((a, b) => {
    if (a.con === SALA_GENERAL || b.con === SALA_GENERAL) return a.con === SALA_GENERAL ? -1 : 1;
    return (b.ultimo?.id ?? 0) - (a.ultimo?.id ?? 0) || a.nombre.localeCompare(b.nombre, "es");
  });
}

/** Conversaciones con algo nuevo que avisar: sin leer, posterior a lo ya visto y que no este abierta a la vista. */
export function porAvisar(r: ResumenChat, ultimoVisto: number, abierta: number | null): ConversacionChat[] {
  return r.conversaciones.filter(
    (c) => c.sinLeer > 0 && c.con !== abierta && c.ultimo !== null && c.ultimo.autorId !== r.yo && c.ultimo.id > ultimoVisto,
  );
}

export function ultimoIdDe(r: ResumenChat): number {
  return Math.max(0, ...r.conversaciones.map((c) => c.ultimo?.id ?? 0));
}
