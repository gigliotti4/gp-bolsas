"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * La tablet no tiene realtime: vuelve a pedir la pagina cada tanto y cuando
 * la pantalla vuelve a estar visible.
 */
export function AutoRefresh({ segundos = 60 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => router.refresh(), segundos * 1000);
    const alVolver = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [router, segundos]);
  return null;
}
