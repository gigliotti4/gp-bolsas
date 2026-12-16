import { ZONA_HORARIA } from "./formato";

/** Prefijo mensual del numero de OT ("2026-12"), con el mes de la fabrica, no del servidor. */
export function prefijoMes(ahora: Date): string {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA_HORARIA,
    year: "numeric",
    month: "2-digit",
  }).formatToParts(ahora);
  const anio = partes.find((p) => p.type === "year")?.value ?? "0000";
  const mes = partes.find((p) => p.type === "month")?.value ?? "00";
  return `${anio}-${mes}`;
}

/** Siguiente numero dentro del mes: "2026-12-001" si no hay anterior. */
export function siguienteNumero(prefijo: string, ultimo: string | null): string {
  const n = ultimo ? Number(ultimo.split("-")[2]) + 1 : 1;
  return `${prefijo}-${String(n).padStart(3, "0")}`;
}

/** El mayor numero del mes comparando el correlativo como numero; null si no hay ninguno con formato AAAA-MM-NNN. */
export function ultimoNumero(numeros: string[]): string | null {
  let mejor: string | null = null;
  let max = 0;
  for (const n of numeros) {
    const m = /^\d{4}-\d{2}-(\d+)$/.exec(n);
    if (m && Number(m[1]) > max) {
      max = Number(m[1]);
      mejor = n;
    }
  }
  return mejor;
}
