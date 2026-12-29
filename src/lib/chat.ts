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

/** Adjunto de un mensaje (sin el contenido: se baja de `/api/chat/archivo/ID`). */
export type ArchivoChat = { id: number; nombre: string; mime: string; tamano: number };

/** Reaccion de un usuario a un mensaje. */
export type ReaccionChat = { emoji: string; usuarioId: number; nombre: string };

/** `texto` puede venir vacio si el mensaje es solo un archivo. */
export type MensajeChat = {
  id: number;
  autorId: number;
  autor: string;
  texto: string;
  creadoEn: string;
  archivo: ArchivoChat | null;
  reacciones: ReaccionChat[];
};

/** Las reacciones que se ofrecen (una por usuario y mensaje, como en WhatsApp). */
export const REACCIONES_CHAT = ["👍", "❤️", "😂", "😮", "😢", "🙏", "✅"] as const;

export function esReaccionValida(emoji: unknown): emoji is (typeof REACCIONES_CHAT)[number] {
  return typeof emoji === "string" && (REACCIONES_CHAT as readonly string[]).includes(emoji);
}

export type GrupoReaccion = { emoji: string; cantidad: number; mia: boolean; nombres: string[] };

/** Reacciones juntadas por emoji, en el orden de la lista (las de otros emojis, al final). */
export function agruparReacciones(reacciones: ReaccionChat[], yo: number): GrupoReaccion[] {
  const grupos = new Map<string, GrupoReaccion>();
  for (const r of reacciones) {
    const g = grupos.get(r.emoji) ?? { emoji: r.emoji, cantidad: 0, mia: false, nombres: [] };
    g.cantidad++;
    g.mia ||= r.usuarioId === yo;
    g.nombres.push(r.usuarioId === yo ? "Vos" : primerNombre(r.nombre));
    grupos.set(r.emoji, g);
  }
  const orden = (e: string) => {
    const i = (REACCIONES_CHAT as readonly string[]).indexOf(e);
    return i < 0 ? REACCIONES_CHAT.length : i;
  };
  return [...grupos.values()].sort((a, b) => orden(a.emoji) - orden(b.emoji));
}

const firmaReacciones = (m: MensajeChat) =>
  m.reacciones
    .map((r) => `${r.usuarioId}:${r.emoji}`)
    .sort()
    .join(",");

/** Cuanto dura el "escribiendo…" sin otro aviso del que escribe. */
export const ESCRIBIENDO_MS = 6_000;
/** Cada cuanto, como mucho, avisa el navegador que se esta escribiendo. */
export const AVISO_ESCRIBIENDO_MS = 2_500;

/**
 * En linea = la pagina pidio el resumen con la pestaña a la vista hace menos de esto
 * (cada pantalla lo pide cada `INTERVALO_RESUMEN_CHAT_MS`).
 */
export const EN_LINEA_MS = 30_000;

export type ConversacionChat = {
  con: number;
  nombre: string;
  /** Rol o sector del usuario. */
  detalle: string;
  /** Un usuario dado de baja: se lee lo viejo pero no se le escribe. */
  activo: boolean;
  sinLeer: number;
  ultimo: MensajeChat | null;
  /** Ultima vez que se lo vio con el sistema a la vista (ISO); null si no se lo vio desde que arranco el servidor. */
  vistoEn: string | null;
};

/** `ahora`: la hora del servidor, para medir "en linea" sin depender del reloj de cada equipo. */
export type ResumenChat = { yo: number; ahora: string; conversaciones: ConversacionChat[] };
/** `leidos`: mis mensajes de la pagina que ya leyo el otro (en General, todos los demas): el visto azul. */
/** `escribiendo`: quienes estan escribiendo en esta conversacion ahora (sin uno mismo). */
export type PaginaChat = { mensajes: MensajeChat[]; hayMas: boolean; leidos: number[]; escribiendo: string[] };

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
/** Agrega los mensajes nuevos y toma los que cambiaron de reacciones; si no cambio nada, devuelve la misma lista. */
export function unirMensajes(actuales: MensajeChat[], nuevos: MensajeChat[]): MensajeChat[] {
  const porId = new Map(actuales.map((m) => [m.id, m]));
  let cambio = false;
  for (const m of nuevos) {
    const antes = porId.get(m.id);
    if (!antes || firmaReacciones(antes) !== firmaReacciones(m)) {
      porId.set(m.id, m);
      cambio = true;
    }
  }
  if (!cambio) return actuales;
  return [...porId.values()].sort((a, b) => a.id - b.id);
}

/** Cambia las reacciones de un mensaje en la lista (lo que contesta `reaccionar`). */
export function conReacciones(mensajes: MensajeChat[], id: number, reacciones: ReaccionChat[]): MensajeChat[] {
  return mensajes.map((m) => (m.id === id ? { ...m, reacciones } : m));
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

export function estaEnLinea(vistoEn: string | null, ahora: string): boolean {
  return vistoEn !== null && Date.parse(ahora) - Date.parse(vistoEn) < EN_LINEA_MS;
}

const fmtHoraPresencia = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" });
const fmtDiaPresencia = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "numeric", timeZone: "America/Argentina/Buenos_Aires" });
const diaDe = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(d);

/** "En línea", "Visto hace 5 min", "Visto hoy a las 14:30", "Visto ayer a las 9:05", "Visto el 27/12"; "" si no hay dato. */
export function textoPresencia(vistoEn: string | null, ahora: string): string {
  if (vistoEn === null) return "";
  if (estaEnLinea(vistoEn, ahora)) return "En línea";
  const visto = new Date(vistoEn);
  const hoy = new Date(ahora);
  const minutos = Math.floor((hoy.getTime() - visto.getTime()) / 60_000);
  if (minutos < 60) return `Visto hace ${Math.max(1, minutos)} min`;
  if (diaDe(visto) === diaDe(hoy)) return `Visto hoy a las ${fmtHoraPresencia.format(visto)}`;
  if (diaDe(visto) === diaDe(new Date(hoy.getTime() - 86_400_000))) return `Visto ayer a las ${fmtHoraPresencia.format(visto)}`;
  return `Visto el ${fmtDiaPresencia.format(visto)}`;
}

/** Cuantos de los otros usuarios estan en linea. */
export function cuantosEnLinea(r: ResumenChat): number {
  return r.conversaciones.filter((c) => c.con !== SALA_GENERAL && c.activo && estaEnLinea(c.vistoEn, r.ahora)).length;
}

/** "Ugarteche, Mauro" -> "Mauro"; "operario-1" queda igual. */
export function primerNombre(nombre: string): string {
  const coma = nombre.indexOf(",");
  const resto = coma < 0 ? nombre : nombre.slice(coma + 1);
  return resto.trim().split(/\s+/)[0] || nombre;
}

/** En un directo, "escribiendo…"; en General, quienes. "" si nadie. */
export function textoEscribiendo(nombres: string[], general: boolean): string {
  if (nombres.length === 0) return "";
  if (!general) return "escribiendo…";
  const n = nombres.map(primerNombre);
  if (n.length === 1) return `${n[0]} está escribiendo…`;
  if (n.length === 2) return `${n[0]} y ${n[1]} están escribiendo…`;
  return `${n.length} personas están escribiendo…`;
}

/** Lo que se muestra de un mensaje en la lista y en los avisos: el texto o, si es solo un archivo, su nombre. */
export function textoDeMensaje(m: Pick<MensajeChat, "texto" | "archivo">): string {
  if (m.texto) return m.texto;
  if (!m.archivo) return "";
  return esNotaDeVoz(m.archivo) ? "🎤 Nota de voz" : `📎 ${m.archivo.nombre}`;
}

/** Tope de una nota de voz (a ~32 kbit/s son poco mas de 1 MB, lejos de los 4 MB de un adjunto). */
export const MAX_SEGUNDOS_VOZ = 300;

/**
 * Formatos en que se intenta grabar, en orden: MP4 (AAC) primero porque lo reproducen todos,
 * iPhone incluido; WebM/Ogg (Opus) para los navegadores que no graban MP4.
 */
export const FORMATOS_GRABACION = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"] as const;

export function formatoGrabacion(admite: (tipo: string) => boolean): string | undefined {
  return FORMATOS_GRABACION.find((t) => admite(t));
}

export type MimeVoz = "audio/mp4" | "audio/webm" | "audio/ogg";

/** Tipo de una nota de voz por su contenido (no por lo que dice el navegador); null si no es audio conocido. */
export function mimeDeVoz(bytes: Uint8Array): MimeVoz | null {
  const empieza = (firma: number[], desde = 0) => firma.every((b, i) => bytes[desde + i] === b);
  if (empieza([0x1a, 0x45, 0xdf, 0xa3])) return "audio/webm"; // EBML (Matroska/WebM)
  if (empieza([0x4f, 0x67, 0x67, 0x53])) return "audio/ogg"; // OggS
  if (empieza([0x66, 0x74, 0x79, 0x70], 4)) return "audio/mp4"; // ....ftyp
  return null;
}

export const EXTENSION_VOZ: Record<MimeVoz, string> = { "audio/mp4": "m4a", "audio/webm": "webm", "audio/ogg": "ogg" };

export function esNotaDeVoz(archivo: Pick<ArchivoChat, "mime">): boolean {
  return archivo.mime.startsWith("audio/");
}

/** 7 -> "0:07"; 75 -> "1:15". */
export function duracionLegible(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function tamanoLegible(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

/** Emojis del boton del chat, los mas usados primero. */
export const EMOJIS_CHAT = [
  "😀", "😂", "😅", "😊", "😍", "😘", "😎", "🤔", "😮", "😢", "😭", "😡",
  "👍", "👎", "👏", "🙏", "💪", "👌", "✌️", "🤝", "🙌", "👀", "💯", "🔥",
  "✅", "❌", "⚠️", "❓", "❤️", "💚", "🎉", "⏰", "📦", "🏭", "🧾", "📄",
  "🚚", "📞", "☕", "🍕", "➡️", "🆗",
] as const;
