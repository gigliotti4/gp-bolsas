import { z } from "zod";
import { ESTADOS_ADMIN, ETIQUETA_ESTADO_ADMIN, type EstadoAdmin } from "../tablero-ot";
import { fechaCorta } from "./formato";
import type { EstadoEtapa } from "./opciones";

/**
 * Conciliar las OT vencidas que siguen abiertas: una persona dice, de cada una,
 * si sigue vigente, si ya se hizo o si se cancela. Nada se cierra solo. Modulo
 * puro, con tests.
 */

export const DECISIONES = ["vigente", "terminada", "cancelada"] as const;
export type Decision = (typeof DECISIONES)[number];
export const ETIQUETA_DECISION: Record<Decision, string> = {
  vigente: "Sigue vigente: falta hacerla",
  terminada: "Ya se hizo: pasarla a Administración",
  cancelada: "No va más: cancelarla",
};

const esFecha = (v: string) => /^20\d{2}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.slice(0, 10) === v;

export const conciliarSchema = z.object({
  id: z.number().int().positive(),
  decision: z.enum(DECISIONES, { message: "Elegí qué pasó con la OT." }),
  /** Nueva fecha de entrega (solo si sigue vigente); vacia, queda la que tenia. */
  fechaEntrega: z.string().refine((v) => v === "" || esFecha(v), { message: "La fecha no es válida." }),
  estadoAdmin: z.enum(ESTADOS_ADMIN).nullable(),
  nota: z.string().trim().max(300, "La nota es como máximo de 300 letras."),
});
export type Conciliacion = z.infer<typeof conciliarSchema>;

/**
 * Por que no se puede cerrar desde aca: con alguien trabajando en la tablet se
 * perderia lo que esta haciendo. Null si se puede.
 */
export function motivoNoConciliar(decision: Decision, etapas: readonly { estado: EstadoEtapa; tramoAbierto: boolean }[]): string | null {
  if (decision === "vigente") return null;
  return etapas.some((e) => e.tramoAbierto)
    ? `Alguien la está trabajando en la tablet: ${decision === "terminada" ? "terminá la etapa" : "pausá la etapa"} ahí primero.`
    : null;
}

/** Lo que queda en el historial. */
export function resumenConciliacion(c: Conciliacion, fechaAnterior: string, sinTerminar: readonly string[]): string {
  const partes: string[] = [];
  if (c.decision === "vigente") {
    partes.push("Revisó la OT vencida: sigue vigente");
    if (c.fechaEntrega && c.fechaEntrega !== fechaAnterior) partes.push(`nueva entrega ${fechaCorta(c.fechaEntrega)} (era ${fechaCorta(fechaAnterior)})`);
  } else if (c.decision === "terminada") {
    partes.push(`Revisó la OT vencida: ya estaba hecha, pasó a ${ETIQUETA_ESTADO_ADMIN[(c.estadoAdmin ?? "terminado") satisfies EstadoAdmin]}`);
    if (sinTerminar.length > 0) partes.push(`se dieron por terminadas sin cargar lo producido: ${sinTerminar.join(", ")}`);
  } else partes.push("Revisó la OT vencida: la canceló");
  return partes.join("; ") + (c.nota ? `. ${c.nota}` : "");
}

export function diasVencida(fechaEntrega: string, hoy: string): number {
  return Math.round((Date.parse(hoy) - Date.parse(fechaEntrega)) / 86_400_000);
}
