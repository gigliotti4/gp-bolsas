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
