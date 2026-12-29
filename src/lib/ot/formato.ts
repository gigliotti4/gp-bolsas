import type { OtCalculo } from "./calculo";
import type { OtDatos } from "./input";
import { DIAS_ENTREGA_DEFECTO } from "./opciones";

export const ZONA_HORARIA = "America/Argentina/Buenos_Aires";

/** Minutos a "10:41 h". Cero o negativo -> "—". */
export function formatearMinutos(min: number): string {
  if (!Number.isFinite(min) || min <= 0) return "—";
  const total = Math.round(min);
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  return `${horas}:${String(resto).padStart(2, "0")} h`;
}

/** Medida de la bolsa para imprimir: "40 x 50" o, si es bobina, "40 cm (bobina)". */
export function medidaTexto(d: OtDatos, c: OtCalculo): string {
  const num = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(n);
  if (d.embalaje.tipo === "Bob" || c.largo === null) return `${num(c.ancho)} cm (bobina)`;
  return `${num(c.ancho)} x ${num(c.largo)}`;
}

/**
 * En una bobina, el ancho con que queda despues de refilar si el trabajo dice
 * otro que el del film: "Bob Lamina ... de 54/70mic" extruida a 57 -> 54. Null
 * si no lo dice o es el mismo.
 */
export function anchoFinalBobina(d: OtDatos, trabajo: string): number | null {
  if (d.embalaje.tipo !== "Bob") return null;
  const m = /(?:^|\s)(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*\/\s*\d+(?:[.,]\d+)?\s*mic/i.exec(trabajo);
  const final = m ? Number(m[1].replace(",", ".")) : null;
  return final !== null && final > 0 && final !== d.extrusion.medida ? final : null;
}

/** Color del film: el de la lista o, si es "Color", su nombre ("Amarillo"). Null si no se definio. */
export function colorFilmTexto(e: Pick<OtDatos["extrusion"], "color" | "colorDetalle">): string | null {
  if (e.color === "Color") return e.colorDetalle?.trim() || "Color";
  return e.color;
}

/** Colores de impresion con su nombre: "1 Azul · 2 Celeste". Sin nombres, "—". */
export function tintasTexto(i: Pick<OtDatos["impresion"], "colores" | "tintas">): string {
  const nombres = (i.tintas ?? []).slice(0, i.colores);
  if (nombres.every((t) => t.trim() === "")) return "—";
  return nombres.map((t, n) => `${n + 1} ${t.trim() || "?"}`).join(" · ");
}

/** Cartel Pallet L22: kg del pallet segun la cantidad de unidades que lleva. */
export function pesoAproxPallet(d: OtDatos, c: OtCalculo, cantidad: number): number {
  if (d.embalaje.tipo === "Bob") return c.kgPorBobina * cantidad;
  return c.bolsasAprox === 0 ? 0 : (c.kgTotal / c.bolsasAprox) * cantidad;
}

/** Fecha "AAAA-MM-DD" en la zona horaria de la fabrica. */
export function fechaIso(fecha: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fecha);
}

/** E73: fecha de entrega por defecto = hoy + 15 dias. */
export function fechaEntregaDefecto(hoy: Date, dias = DIAS_ENTREGA_DEFECTO): string {
  return fechaIso(new Date(hoy.getTime() + dias * 86_400_000));
}

/** "2026-12-22" -> "22/12/2026" sin pasar por Date (evita corrimientos de zona horaria). */
export function fechaCorta(iso: string): string {
  return iso.split("-").reverse().join("/");
}
