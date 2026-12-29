"use client";

import { useEffect, useSyncExternalStore } from "react";
import { BellRing } from "lucide-react";
import { activarDispositivo, desactivarDispositivo, probarNotificacion } from "@/app/notificaciones-actions";
import { CLAVE_PUSH_ACTIVO } from "@/lib/push-navegador";
import type { EstadoDispositivo } from "@/lib/push";

/*
 * Estado en el modulo, como los avisos: el control esta en el menu lateral y en el del
 * celular, y cada pagina los vuelve a montar.
 */
type Estado = {
  /** "oculto": sin datos todavia, el servidor sin claves o un navegador que no las admite. */
  fase: "oculto" | "iphone" | "bloqueado" | "apagado" | "activo";
  general: boolean;
  ocupado: boolean;
  mensaje: string | null;
};
const INICIAL: Estado = { fase: "oculto", general: true, ocupado: false, mensaje: null };
let estado: Estado = INICIAL;
let clave: string | null = null;
let deUsuario: number | null = null;
const oyentes = new Set<() => void>();

function cambiar(c: Partial<Estado>) {
  estado = { ...estado, ...c };
  oyentes.forEach((o) => o());
}
function marcar(fase: Estado["fase"]) {
  localStorage.setItem(CLAVE_PUSH_ACTIVO, fase === "activo" ? "1" : "0");
  cambiar({ fase });
}

const admitePush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

async function suscripcionActual(): Promise<PushSubscription | null> {
  const registro = await navigator.serviceWorker.getRegistration("/");
  return (await registro?.pushManager.getSubscription()) ?? null;
}

async function cargar(usuarioId: number) {
  if (deUsuario === usuarioId) return;
  deUsuario = usuarioId;
  cambiar(INICIAL);
  try {
    const admite = admitePush();
    const s = admite ? await suscripcionActual() : null;
    const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: s?.endpoint ?? null }) });
    if (!r.ok || r.redirected || !r.headers.get("content-type")?.includes("json")) throw new Error("sin respuesta");
    const d = (await r.json()) as EstadoDispositivo;
    if (deUsuario !== usuarioId) return;
    clave = d.clave;
    if (!clave) return marcar("oculto");
    // En iPhone y iPad solo existen con la app agregada a la pantalla de inicio.
    if (!admite) return marcar(/iPhone|iPad|iPod/.test(navigator.userAgent) ? "iphone" : "oculto");
    cambiar({ general: d.general });
    marcar(Notification.permission === "denied" ? "bloqueado" : d.activo && Notification.permission === "granted" ? "activo" : "apagado");
  } catch {
    // Sin conexion: se vuelve a intentar en la proxima pantalla.
    if (deUsuario === usuarioId) deUsuario = null;
  }
}

function bytesDe(base64url: string): Uint8Array<ArrayBuffer> {
  const crudo = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(crudo, (c) => c.charCodeAt(0));
}

async function suscribir(claveServidor: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register("/sw.js");
  const registro = await navigator.serviceWorker.ready;
  // Siempre una nueva: la que quedo puede estar dada de baja en el servicio de push o ser de otra clave.
  await (await registro.pushManager.getSubscription())?.unsubscribe();
  return registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytesDe(claveServidor) });
}

/** Un navegador recien instalado puede tardar cerca de un minuto en registrarse en su servicio de push, o quedar colgado. */
const ESPERA_SUSCRIPCION_MS = 60_000;
class Demora extends Error {}

function conLimite<T>(promesa: Promise<T>): Promise<T> {
  return new Promise((listo, falla) => {
    const t = setTimeout(() => falla(new Demora()), ESPERA_SUSCRIPCION_MS);
    promesa.then(listo, falla).finally(() => clearTimeout(t));
  });
}

async function hacer(tarea: () => Promise<string | null>) {
  cambiar({ ocupado: true, mensaje: null });
  let mensaje: string | null;
  try {
    mensaje = await tarea();
  } catch (e) {
    mensaje = e instanceof Demora ? "El navegador no respondió. Esperá un minuto y tocá de nuevo." : "No se pudo. Fijate la conexión e intentá de nuevo.";
  }
  cambiar({ ocupado: false, mensaje });
}

async function probar(): Promise<string> {
  const s = await suscripcionActual();
  if (s && (await probarNotificacion(s.endpoint))) return "Te mandamos una de prueba.";
  // El servicio de push la dio de baja: hay que activarla de nuevo.
  marcar("apagado");
  return "La de prueba no salió. Tocá «Activar notificaciones» de nuevo.";
}

const activar = () =>
  hacer(async () => {
    if (!clave) return null;
    // Lo primero: iPhone solo deja pedir el permiso como respuesta directa al toque.
    const permiso = await Notification.requestPermission();
    if (permiso !== "granted") {
      if (permiso === "denied") marcar("bloqueado");
      return null;
    }
    const s = await conLimite(suscribir(clave));
    const r = await activarDispositivo(s.toJSON(), estado.general);
    if (r.error) return r.error;
    marcar("activo");
    return probar();
  });

const desactivar = () =>
  hacer(async () => {
    const s = await suscripcionActual();
    await desactivarDispositivo(s?.endpoint ?? null);
    await s?.unsubscribe();
    marcar("apagado");
    return null;
  });

const cambiarGeneral = (general: boolean) =>
  hacer(async () => {
    const s = await suscripcionActual();
    if (!s) {
      marcar("apagado");
      return null;
    }
    const r = await activarDispositivo(s.toJSON(), general);
    if (r.error) return r.error;
    cambiar({ general });
    return null;
  });

/** Activa o apaga las notificaciones push de este dispositivo: llegan con la app cerrada. */
export function Notificaciones({ usuarioId }: { usuarioId: number }) {
  const e = useSyncExternalStore(
    (o) => {
      oyentes.add(o);
      return () => oyentes.delete(o);
    },
    () => estado,
    () => INICIAL,
  );
  useEffect(() => void cargar(usuarioId), [usuarioId]);

  if (e.fase === "oculto") return null;
  return (
    <div className="flex flex-col gap-2 text-sm" aria-label="Notificaciones" role="group">
      {e.fase === "iphone" && (
        <p className="text-xs text-foreground/70">
          Para recibir notificaciones en el iPhone: tocá Compartir, «Agregar a inicio» y abrí el sistema desde ese ícono.
        </p>
      )}
      {e.fase === "bloqueado" && (
        <p className="text-xs text-foreground/70">Las notificaciones están bloqueadas. Habilitalas en los ajustes de la app o del navegador y volvé a entrar.</p>
      )}
      {e.fase === "apagado" && (
        <button type="button" onClick={() => void activar()} disabled={e.ocupado} className="btn btn-primary w-full px-2 py-2 text-sm disabled:opacity-60">
          <BellRing size={16} aria-hidden="true" /> {e.ocupado ? "Activando… puede tardar un minuto" : "Activar notificaciones"}
        </button>
      )}
      {e.fase === "activo" && (
        <>
          <p className="flex items-center gap-2 font-semibold text-strong">
            <BellRing size={16} className="text-brand" aria-hidden="true" /> Notificaciones activadas
          </p>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={e.general} disabled={e.ocupado} onChange={(x) => void cambiarGeneral(x.target.checked)} />
            Avisar también el chat General
          </label>
          <div className="flex gap-4 text-xs font-semibold">
            <button type="button" disabled={e.ocupado} onClick={() => void hacer(probar)} className="py-1 text-brand hover:underline">
              Probar
            </button>
            <button type="button" disabled={e.ocupado} onClick={() => void desactivar()} className="py-1 text-foreground/70 hover:underline">
              Desactivar
            </button>
          </div>
        </>
      )}
      {e.mensaje && (
        <p role="status" className="text-xs">
          {e.mensaje}
        </p>
      )}
    </div>
  );
}
