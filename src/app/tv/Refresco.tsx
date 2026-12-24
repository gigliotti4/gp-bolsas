"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { COOKIE_ULTIMA_PANTALLA } from "@/lib/pwa";

const CADA_MS = 30_000;
/** Cada tanto se recarga la pagina entera, para no arrastrar memoria dias enteros. */
const RECARGA_COMPLETA_MS = 6 * 60 * 60_000;
const cargadaEn = Date.now();

function suscribirPantallaCompleta(avisar: () => void) {
  document.addEventListener("fullscreenchange", avisar);
  return () => document.removeEventListener("fullscreenchange", avisar);
}
/** El navegador deja pasar a pantalla completa y todavia no esta. */
const faltaPantallaCompleta = () => document.fullscreenEnabled && !document.fullscreenElement;

/**
 * Pasa a pantalla completa (sin la barra del navegador) con cualquier tecla del
 * control o un toque: el navegador solo lo permite despues de un gesto de alguien.
 */
function pedirPantallaCompleta(e: KeyboardEvent | PointerEvent) {
  if (e instanceof KeyboardEvent && e.key === "Escape") return;
  if (!faltaPantallaCompleta()) return;
  void document.documentElement.requestFullscreen?.().catch(() => {});
}

/**
 * La tele no tiene quien la toque: pide la pantalla de nuevo cada 30 segundos y
 * al volver a estar visible. Antes prueba la conexion con un pedido chico: si el
 * refresco de Next falla, el navegador salta a su pagina de error y la tele queda
 * sin datos. Sin conexion deja lo ultimo y lo avisa. Tambien pide que la pantalla
 * no se apague (Wake Lock), donde el navegador lo permite. Con OK en el control
 * pasa a pantalla completa; la recarga de cada 6 horas no se hace en pantalla
 * completa, porque la sacaria de ahi y no hay quien vuelva a apretar OK.
 */
export function Refresco({ codigo, actualizado }: { codigo: string; actualizado: string }) {
  const router = useRouter();
  const [sinConexion, setSinConexion] = useState(false);
  const ofrecerPantallaCompleta = useSyncExternalStore(suscribirPantallaCompleta, faltaPantallaCompleta, () => false);

  useEffect(() => {
    // La app instalada de las teles abre directo en esta pantalla la proxima vez.
    document.cookie = `${COOKIE_ULTIMA_PANTALLA}=${codigo}; path=/tv; max-age=31536000; SameSite=Lax`;
  }, [codigo]);

  useEffect(() => {
    window.addEventListener("keydown", pedirPantallaCompleta);
    window.addEventListener("pointerdown", pedirPantallaCompleta);
    return () => {
      window.removeEventListener("keydown", pedirPantallaCompleta);
      window.removeEventListener("pointerdown", pedirPantallaCompleta);
    };
  }, []);

  useEffect(() => {
    let cancelado = false;
    let bloqueo: WakeLockSentinel | null = null;

    async function hayConexion() {
      try {
        const r = await fetch(`/tv/${codigo}/estado`, { cache: "no-store", signal: AbortSignal.timeout(10_000) });
        // 404: la pantalla se quito o cambio de codigo; el refresco muestra el aviso.
        return r.ok || r.status === 404;
      } catch {
        return false;
      }
    }

    async function refrescar() {
      const ok = await hayConexion();
      if (cancelado) return;
      setSinConexion(!ok);
      if (!ok) return;
      if (Date.now() - cargadaEn > RECARGA_COMPLETA_MS && !document.fullscreenElement) window.location.reload();
      else router.refresh();
    }

    async function mantenerEncendida() {
      try {
        if (document.visibilityState === "visible" && (!bloqueo || bloqueo.released)) {
          bloqueo = (await navigator.wakeLock?.request("screen")) ?? null;
        }
      } catch {
        // Sin permiso o sin soporte: la tele se maneja con su propia configuracion.
      }
    }

    const alVolver = () => {
      if (document.visibilityState !== "visible") return;
      void mantenerEncendida();
      void refrescar();
    };

    void mantenerEncendida();
    const id = setInterval(refrescar, CADA_MS);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      cancelado = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
      void bloqueo?.release().catch(() => {});
    };
  }, [codigo, router]);

  return sinConexion ? (
    <p role="status" className="aviso-atencion rounded-btn px-[0.8rem] py-[0.2rem] font-semibold">
      Sin conexión con el sistema: se ve lo último, de las {actualizado}. Se reintenta solo.
    </p>
  ) : (
    <p>
      Actualizado a las {actualizado} · se actualiza solo cada 30 segundos
      {ofrecerPantallaCompleta && <strong className="text-strong"> · Apretá OK en el control para verla en pantalla completa</strong>}
    </p>
  );
}
