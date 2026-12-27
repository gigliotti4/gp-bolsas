"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { Bell, Volume2, VolumeX, X } from "lucide-react";
import {
  cuerpoAviso,
  enlaceAviso,
  INTERVALO_AVISOS_MS,
  porAnunciar,
  tituloAviso,
  type AvisoPedido,
  type RespuestaAvisos,
} from "@/lib/avisos";

/*
 * Estado del modulo y no del componente: cada pagina vuelve a montar el AppShell,
 * y las tarjetas, el ultimo pedido visto y el audio tienen que sobrevivir a la navegacion.
 */
type Estado = { sinAtender: number; tarjetas: AvisoPedido[]; sonido: boolean; permiso: NotificationPermission | "no" };
const INICIAL: Estado = { sinAtender: 0, tarjetas: [], sonido: true, permiso: "no" };
let estado: Estado = INICIAL;
let leidoDelNavegador = false;
const oyentes = new Set<() => void>();
/** Ultimo pedido que vio esta pestaña; null hasta la primera consulta (que no avisa lo viejo). */
let ultimoVisto: number | null = null;
let audio: AudioContext | null = null;
let desbloqueoPuesto = false;

/** Ultimo pedido anunciado con sonido, compartido entre pestañas: suena en una sola. */
const CLAVE_ANUNCIADO = "gp_avisos_anunciado";
const CLAVE_SONIDO = "gp_avisos_sonido";
const MAX_TARJETAS = 3;

function cambiar(f: (e: Estado) => Estado) {
  estado = f(estado);
  oyentes.forEach((o) => o());
}

function suscribir(o: () => void) {
  oyentes.add(o);
  return () => oyentes.delete(o);
}

function leer(): Estado {
  if (!leidoDelNavegador) {
    leidoDelNavegador = true;
    estado = {
      ...estado,
      sonido: localStorage.getItem(CLAVE_SONIDO) !== "0",
      permiso: "Notification" in window ? Notification.permission : "no",
    };
  }
  return estado;
}

function anunciado(): number {
  return Number(localStorage.getItem(CLAVE_ANUNCIADO) ?? 0) || 0;
}

/** El navegador no deja sonar nada hasta que la persona toca la pagina: se prepara al primer toque. */
function prepararAudio() {
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") void audio.resume();
  } catch {
    audio = null;
  }
}

/** "Ding-dong" corto, generado (sin archivo de sonido). */
function sonar() {
  prepararAudio();
  const ctx = audio;
  if (!ctx) return;
  const t0 = ctx.currentTime + 0.02;
  for (const [frecuencia, demora] of [
    [880, 0],
    [1318.5, 0.18],
  ]) {
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = frecuencia;
    vol.gain.setValueAtTime(0.0001, t0 + demora);
    vol.gain.exponentialRampToValueAtTime(0.3, t0 + demora + 0.02);
    vol.gain.exponentialRampToValueAtTime(0.0001, t0 + demora + 0.7);
    osc.connect(vol).connect(ctx.destination);
    osc.start(t0 + demora);
    osc.stop(t0 + demora + 0.75);
  }
}

/** Aviso del sistema operativo, para cuando el sistema esta en otra pestaña o ventana. */
function notificar(p: AvisoPedido) {
  try {
    const n = new Notification(tituloAviso(p), { body: cuerpoAviso(p), tag: `pedido-web-${p.id}`, icon: "/pwa/icono-192.png" });
    n.onclick = () => {
      window.focus();
      window.location.assign(enlaceAviso(p));
      n.close();
    };
  } catch {
    // Algunos navegadores (Android) solo notifican desde un service worker: queda la tarjeta y el sonido.
  }
}

async function pedirPermiso() {
  if (!("Notification" in window)) return;
  const permiso = await Notification.requestPermission();
  cambiar((e) => ({ ...e, permiso }));
}

/**
 * Campanita de la cabecera: cuantos pedidos web hay sin atender y, cuando llega uno
 * (del cotizador o de Gepé), una tarjeta abajo a la derecha, un sonido y, si el sistema
 * esta en otra pestaña o ventana, el aviso del sistema operativo.
 */
export function AvisosPedidos() {
  const e = useSyncExternalStore(suscribir, leer, () => INICIAL);
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!desbloqueoPuesto) {
      desbloqueoPuesto = true;
      const desbloquear = () => {
        prepararAudio();
        if (audio?.state === "running") {
          window.removeEventListener("pointerdown", desbloquear);
          window.removeEventListener("keydown", desbloquear);
        }
      };
      window.addEventListener("pointerdown", desbloquear);
      window.addEventListener("keydown", desbloquear);
    }
  }, []);

  useEffect(() => {
    let vivo = true;
    let enCurso = false;
    const consultar = async () => {
      if (enCurso) return;
      enCurso = true;
      try {
        const r = await fetch(ultimoVisto === null ? "/api/avisos" : `/api/avisos?desde=${ultimoVisto}`, { cache: "no-store" });
        // Sin sesion el proxy redirige al login: no es JSON y no hay nada que avisar.
        if (!r.ok || r.redirected || !r.headers.get("content-type")?.includes("json")) return;
        const d = (await r.json()) as RespuestaAvisos;
        if (!vivo) return;
        const primera = ultimoVisto === null;
        cambiar((x) => ({ ...x, sinAtender: d.sinAtender }));
        if (!primera && d.pedidos.length > 0) {
          cambiar((x) => ({
            ...x,
            tarjetas: [...x.tarjetas.filter((t) => !d.pedidos.some((p) => p.id === t.id)), ...d.pedidos].slice(-MAX_TARJETAS),
          }));
          const nuevos = porAnunciar(d.pedidos, anunciado());
          if (nuevos.length > 0) {
            localStorage.setItem(CLAVE_ANUNCIADO, String(Math.max(...nuevos.map((p) => p.id))));
            if (estado.sonido) sonar();
            if (document.hidden && estado.permiso === "granted") nuevos.forEach(notificar);
          }
          if (pathname === "/presupuestos" || pathname === "/presupuestos/web") router.refresh();
        }
        if (primera) localStorage.setItem(CLAVE_ANUNCIADO, String(Math.max(anunciado(), d.ultimoId)));
        ultimoVisto = Math.max(ultimoVisto ?? 0, d.ultimoId);
      } catch {
        // Sin conexion: se vuelve a intentar en la proxima vuelta.
      } finally {
        enCurso = false;
      }
    };
    void consultar();
    const timer = setInterval(consultar, INTERVALO_AVISOS_MS);
    const alVolver = () => {
      if (!document.hidden) void consultar();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [pathname, router]);

  const alternarSonido = () => {
    const sonido = !e.sonido;
    localStorage.setItem(CLAVE_SONIDO, sonido ? "1" : "0");
    cambiar((x) => ({ ...x, sonido }));
    if (sonido) {
      sonar();
      if (e.permiso === "default") void pedirPermiso();
    }
  };

  const cerrar = (id: number) => cambiar((x) => ({ ...x, tarjetas: x.tarjetas.filter((t) => t.id !== id) }));

  return (
    <>
      <div className="flex items-center gap-1">
        <Link
          href="/presupuestos/web"
          title={e.sinAtender > 0 ? `Pedidos web sin atender: ${e.sinAtender}` : "Pedidos web: ninguno sin atender"}
          aria-label={e.sinAtender > 0 ? `Pedidos web sin atender: ${e.sinAtender}` : "Pedidos web: ninguno sin atender"}
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-btn text-foreground/70 transition-colors hover:bg-tint hover:text-strong"
        >
          <Bell size={20} aria-hidden="true" />
          {e.sinAtender > 0 && (
            <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-danger px-1 text-center text-[0.7rem] font-bold leading-5 text-white">
              {e.sinAtender > 99 ? "99+" : e.sinAtender}
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={alternarSonido}
          title={e.sonido ? "Sonido de los avisos: activado (tocá para silenciar)" : "Sonido de los avisos: silenciado (tocá para activar)"}
          aria-label={e.sonido ? "Silenciar el sonido de los avisos" : "Activar el sonido de los avisos"}
          aria-pressed={e.sonido}
          className="inline-flex h-9 w-9 items-center justify-center rounded-btn text-foreground/70 transition-colors hover:bg-tint hover:text-strong"
        >
          {e.sonido ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
        </button>
      </div>

      <div role="status" aria-live="polite" className="fixed bottom-4 right-4 z-50 grid w-[22rem] max-w-[calc(100vw-2rem)] gap-2">
        {e.tarjetas.map((p) => (
          <div key={p.id} className="rounded-btn border border-line border-l-4 border-l-brand bg-background p-3 text-sm shadow-lg">
            <div className="flex items-start gap-2">
              <Bell size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-strong">{tituloAviso(p)}</p>
                <p className="mt-0.5 text-foreground/80">{cuerpoAviso(p)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <Link href={enlaceAviso(p)} onClick={() => cerrar(p.id)} className="btn btn-primary px-3 py-1 text-sm">
                    Ver el pedido
                  </Link>
                  {e.permiso === "default" && (
                    <button type="button" onClick={() => void pedirPermiso()} className="text-xs font-semibold text-brand hover:underline">
                      Avisarme también en otra ventana
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => cerrar(p.id)}
                title="Cerrar el aviso"
                aria-label="Cerrar el aviso"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-btn text-foreground/60 hover:bg-tint hover:text-strong"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
