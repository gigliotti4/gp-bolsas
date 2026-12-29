"use client";

import { useSyncExternalStore } from "react";
import { INTERVALO_RESUMEN_CHAT_MS, porAvisar, ultimoIdDe, type ConversacionChat, type ResumenChat, textoDeMensaje } from "@/lib/chat";
import { pushActivo } from "@/lib/push-navegador";
import { NOTAS_CHAT, sonar } from "@/lib/sonido";

/*
 * Estado del chat en el modulo, como en `AvisosPedidos`: cada pagina vuelve a montar la
 * cabecera y las tarjetas y lo ya avisado tienen que sobrevivir a la navegacion.
 */
type Estado = { resumen: ResumenChat | null; tarjetas: ConversacionChat[]; sonido: boolean };
const INICIAL: Estado = { resumen: null, tarjetas: [], sonido: true };
let estado: Estado = INICIAL;
let leidoDelNavegador = false;
const oyentes = new Set<() => void>();
/** Ultimo mensaje que vio esta pestaña; null hasta la primera consulta (que no avisa lo viejo). */
let ultimoVisto: number | null = null;
/** Conversacion abierta en la pantalla de chat, o null. */
let abierta: number | null = null;
let enCurso = false;

const CLAVE_SONIDO = "gp_chat_sonido";
/** Ultimo mensaje anunciado, compartido entre pestañas: suena en una sola. */
const CLAVE_ANUNCIADO = "gp_chat_anunciado";
const MAX_TARJETAS = 3;

function cambiar(cambio: Partial<Estado>) {
  estado = { ...estado, ...cambio };
  oyentes.forEach((o) => o());
}

function leer(): Estado {
  if (!leidoDelNavegador) {
    leidoDelNavegador = true;
    estado = { ...estado, sonido: localStorage.getItem(CLAVE_SONIDO) !== "0" };
  }
  return estado;
}

export function useChat(): Estado {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    leer,
    () => INICIAL,
  );
}

export function abrirConversacion(con: number | null) {
  abierta = con;
  if (con !== null) cerrarTarjeta(con);
}

export function cerrarTarjeta(con: number) {
  if (estado.tarjetas.some((t) => t.con === con)) cambiar({ tarjetas: estado.tarjetas.filter((t) => t.con !== con) });
}

export function alternarSonidoChat() {
  const sonido = !estado.sonido;
  localStorage.setItem(CLAVE_SONIDO, sonido ? "1" : "0");
  cambiar({ sonido });
  if (sonido) {
    sonar(NOTAS_CHAT);
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
  }
}

/** Pide JSON a una ruta del chat; null sin sesion (el proxy redirige al login) o con error. */
export async function pedirChat<T>(url: string): Promise<T | null> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok || r.redirected || !r.headers.get("content-type")?.includes("json")) return null;
  return (await r.json()) as T;
}

function notificar(c: ConversacionChat, ruta: string) {
  try {
    const n = new Notification(tituloTarjeta(c), { body: c.ultimo ? textoDeMensaje(c.ultimo) : undefined, tag: `chat-${c.con}`, icon: "/pwa/icono-192.png" });
    n.onclick = () => {
      window.focus();
      window.location.assign(enlaceChat(ruta, c.con));
      n.close();
    };
  } catch {
    // Android solo notifica desde un service worker: queda la tarjeta y el sonido.
  }
}

export function enlaceChat(ruta: string, con: number): string {
  return `${ruta}?con=${con}`;
}

export function tituloTarjeta(c: ConversacionChat): string {
  return c.con === 0 ? `${c.ultimo?.autor ?? ""} en General` : c.nombre;
}

export async function consultarResumen(ruta: string) {
  if (enCurso) return;
  enCurso = true;
  try {
    const r = await pedirChat<ResumenChat>(document.hidden ? "/api/chat" : "/api/chat?visible=1");
    if (!r) return;
    // Entro otro usuario en la misma pestaña: no se le muestra nada del anterior.
    if (estado.resumen && estado.resumen.yo !== r.yo) {
      ultimoVisto = null;
      cambiar({ tarjetas: [] });
    }
    const nuevas = ultimoVisto === null ? [] : porAvisar(r, ultimoVisto, document.hidden ? null : abierta);
    const vigentes = estado.tarjetas.filter((t) => !nuevas.some((n) => n.con === t.con) && r.conversaciones.some((c) => c.con === t.con && c.sinLeer > 0));
    // En la pantalla de chat la lista ya muestra lo sin leer: ahi solo suena.
    cambiar({ resumen: r, tarjetas: [...vigentes, ...(abierta === null ? nuevas : [])].slice(-MAX_TARJETAS) });
    const ultimo = ultimoIdDe(r);
    const anunciado = Number(localStorage.getItem(CLAVE_ANUNCIADO)) || 0;
    const sinAnunciar = nuevas.filter((c) => (c.ultimo?.id ?? 0) > anunciado);
    if (sinAnunciar.length > 0) {
      localStorage.setItem(CLAVE_ANUNCIADO, String(ultimo));
      if (estado.sonido) sonar(NOTAS_CHAT);
      if (document.hidden && !pushActivo() && "Notification" in window && Notification.permission === "granted") sinAnunciar.forEach((c) => notificar(c, ruta));
    }
    ultimoVisto = Math.max(ultimoVisto ?? 0, ultimo);
  } catch {
    // Sin conexion: se vuelve a intentar en la proxima vuelta.
  } finally {
    enCurso = false;
  }
}

/** Consulta cada pocos segundos y al volver a la pestaña. Devuelve como cortarla. */
export function seguirResumen(ruta: string) {
  const consultar = () => void consultarResumen(ruta);
  consultar();
  const timer = setInterval(consultar, INTERVALO_RESUMEN_CHAT_MS);
  const alVolver = () => {
    if (!document.hidden) consultar();
  };
  document.addEventListener("visibilitychange", alVolver);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", alVolver);
  };
}
