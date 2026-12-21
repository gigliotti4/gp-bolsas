"use client";

import { useSyncExternalStore } from "react";
import { ZONA_HORARIA } from "@/lib/ot/formato";

const hora = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA_HORARIA, hour: "2-digit", minute: "2-digit", hour12: false });
const partesDia = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA_HORARIA, weekday: "long", day: "2-digit", month: "2-digit" });
/** "lunes 21/12" (el formato de es-AR varia entre navegadores: se arma a mano). */
function dia(fecha: Date): string {
  const p = Object.fromEntries(partesDia.formatToParts(fecha).map((x) => [x.type, x.value]));
  return `${p.weekday} ${p.day}/${p.month}`;
}

function suscribir(avisar: () => void) {
  const id = setInterval(avisar, 5_000);
  return () => clearInterval(id);
}
const minutoActual = () => Math.floor(Date.now() / 60_000);
// En el servidor no hay hora de la tele: se dibuja vacio y el navegador lo completa.
const sinHora = () => null;

/** Hora y dia de la fabrica, grandes, para la cabecera de la pantalla. */
export function Reloj() {
  const minuto = useSyncExternalStore(suscribir, minutoActual, sinHora);
  const fecha = minuto === null ? null : new Date(minuto * 60_000);
  return (
    <div className="text-right leading-none">
      <p className="text-[2.6rem] font-bold tabular-nums text-strong">{fecha ? hora.format(fecha) : "--:--"}</p>
      <p className="mt-[0.3rem] text-[1.05rem] first-letter:uppercase">{fecha ? dia(fecha) : " "}</p>
    </div>
  );
}
