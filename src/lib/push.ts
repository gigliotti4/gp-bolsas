/**
 * Notificaciones push (llegan al celular con la app cerrada). Puro: lo comparten el
 * servidor, el boton que las activa y los tests. El envio esta en `push-datos.ts` y
 * que se avisa a quien, en `push-avisos.ts`.
 */
import { cuerpoAviso, enlaceAviso, tituloAviso, type AvisoPedido } from "./avisos";
import { SALA_GENERAL } from "./chat";
import { accedeANotas } from "./ot/notas";
import type { Sector } from "./ot/opciones";
import { tieneOficina, type Permiso } from "./permisos";

/** Lo que recibe el service worker (`public/sw.js`). `tag`: una notificacion nueva reemplaza a la anterior igual. */
export type NotificacionPush = { titulo: string; cuerpo: string; url: string; tag: string };
export type SuscripcionPush = { endpoint: string; p256dh: string; auth: string };
export type EstadoDispositivo = { clave: string | null; activo: boolean; general: boolean };

export const MAX_DISPOSITIVOS = 10;
const MAX_CUERPO = 180;

/**
 * Servicios de push de los navegadores (Chrome y Edge en Android, Firefox, Safari, Edge en
 * Windows). El servidor le hace un pedido a esa direccion y la manda el navegador: sin esta
 * lista, cualquiera con usuario podria hacer que el servidor le pegue a otra maquina.
 */
const SERVICIOS = ["fcm.googleapis.com", ".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com"];

export function endpointValido(valor: unknown): valor is string {
  if (typeof valor !== "string" || valor.length > 2000) return false;
  let u: URL;
  try {
    u = new URL(valor);
  } catch {
    return false;
  }
  if (u.protocol !== "https:" || u.port !== "" || u.username !== "" || u.password !== "") return false;
  return SERVICIOS.some((s) => (s.startsWith(".") ? u.hostname.endsWith(s) : u.hostname === s));
}

/** La suscripcion que manda el navegador (`PushSubscription.toJSON()`), o null si no sirve. */
export function leerSuscripcion(valor: unknown): SuscripcionPush | null {
  const v = valor as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const p256dh = v?.keys?.p256dh;
  const auth = v?.keys?.auth;
  if (!endpointValido(v?.endpoint)) return null;
  // Clave publica P-256 sin comprimir (65 bytes) y secreto de 16 bytes, en base64url.
  if (typeof p256dh !== "string" || !/^[\w-]{87}=?$/.test(p256dh)) return null;
  if (typeof auth !== "string" || !/^[\w-]{22}(==)?$/.test(auth)) return null;
  return { endpoint: v!.endpoint as string, p256dh, auth };
}

export function recortar(texto: string, max = MAX_CUERPO): string {
  const t = texto.replace(/\s+/g, " ").trim();
  // Por caracteres completos, para no cortar un emoji al medio.
  const letras = Array.from(t);
  return letras.length <= max ? t : `${letras.slice(0, max - 1).join("").trimEnd()}…`;
}

type Destinatario = { id: number; permisos: readonly Permiso[]; sector: Sector | null };

/** `con`: la conversacion como la ve quien recibe (0 = General; si no, el autor). */
export function notificacionMensaje(m: { autor: string; texto: string }, con: number, para: Pick<Destinatario, "permisos">): NotificacionPush {
  return {
    titulo: con === SALA_GENERAL ? `${m.autor} en General` : m.autor,
    cuerpo: recortar(m.texto),
    url: `${tieneOficina(para.permisos) ? "/chat" : "/produccion/chat"}?con=${con}`,
    tag: `chat-${con}`,
  };
}

export function notificacionPedido(p: AvisoPedido): NotificacionPush {
  return { titulo: tituloAviso(p), cuerpo: recortar(cuerpoAviso(p)), url: enlaceAviso(p), tag: `pedido-web-${p.id}` };
}

export type OtConNota = { id: number; numero: string; etapas: { id: number; sector: Sector }[] };

/** Null si ya no puede abrir esa OT (le sacaron el permiso o lo cambiaron de sector). */
export function notificacionNota(ot: OtConNota, n: { autor: string; texto: string }, para: Destinatario): NotificacionPush | null {
  if (!accedeANotas(para, ot.etapas.map((e) => e.sector))) return null;
  const etapa = ot.etapas.find((e) => e.sector === para.sector) ?? ot.etapas[0];
  if (!para.permisos.includes("ordenes.ver") && !etapa) return null;
  return {
    titulo: `Nota en la OT ${ot.numero}`,
    cuerpo: recortar(`${n.autor}: ${n.texto}`),
    url: para.permisos.includes("ordenes.ver") ? `/ordenes/${ot.id}#notas` : `/produccion/${etapa.id}#notas`,
    tag: `ot-nota-${ot.id}`,
  };
}
