"use client";

import { useSyncExternalStore } from "react";
import { formatearMinutos } from "@/lib/ot/formato";

// Reloj compartido: avisa cada segundo a los cronometros montados.
function suscribir(avisar: () => void) {
  const id = setInterval(avisar, 1_000);
  return () => clearInterval(id);
}
const segundoActual = () => Math.floor(Date.now() / 1000);
// En el servidor (y en la hidratacion) no hay hora: se muestra lo acumulado.
const sinHora = () => null;

/**
 * Tiempo trabajado de la etapa: los minutos ya acumulados mas el tramo abierto
 * desde `ultimoInicioEn` si esta en curso. Mientras corre se ve con segundos y
 * avanza cada segundo; detenida muestra solo h:mm.
 */
export function Cronometro({ minutosBase, desde }: { minutosBase: number; desde: string | null }) {
  const segundo = useSyncExternalStore(desde ? suscribir : () => () => {}, desde ? segundoActual : sinHora, sinHora);
  const ahora = segundo === null ? null : segundo * 1000;

  if (!desde) return <span>{minutosBase > 0 ? formatearMinutos(minutosBase) : "0:00 h"}</span>;

  // Hasta que el navegador monte el componente se muestra lo acumulado, sin segundos,
  // para que el HTML del servidor y el del cliente coincidan.
  if (ahora === null) return <span>{formatearMinutos(minutosBase)}</span>;

  const segundosAbiertos = Math.max(0, Math.floor((ahora - new Date(desde).getTime()) / 1000));
  const total = Math.floor(minutosBase * 60) + segundosAbiertos;
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const dd = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="tabular-nums" title="En curso">
      {h}:{dd(m)}:{dd(s)}
    </span>
  );
}
