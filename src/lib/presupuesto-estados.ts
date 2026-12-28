import { z } from "zod";

/**
 * Seguimiento comercial del presupuesto: estados, transiciones permitidas y
 * bitacora. Sin dependencias de Next ni de la base: se comparte con el
 * navegador y tiene tests.
 */

export const ESTADOS_PRESUPUESTO = ["borrador", "enviado", "aceptado", "rechazado"] as const;
export type EstadoPresupuesto = (typeof ESTADOS_PRESUPUESTO)[number];

export const ETIQUETA_ESTADO_PRESUPUESTO: Record<EstadoPresupuesto, string> = {
  borrador: "Borrador",
  enviado: "Enviado",
  aceptado: "Aceptado",
  rechazado: "Rechazado",
};

/**
 * Desde que estados se genera la OT de un item (como la nota de venta): generarla es la aceptacion del
 * cliente, asi que un borrador o un enviado pasan a aceptado al guardar la OT. Uno rechazado no.
 */
export const ESTADOS_QUE_GENERAN_OT: readonly EstadoPresupuesto[] = ["borrador", "enviado", "aceptado"];
export const generaOt = (estado: EstadoPresupuesto) => ESTADOS_QUE_GENERAN_OT.includes(estado);

/** Un evento de la bitacora: cambio de estado o nota de seguimiento. */
export const TIPOS_EVENTO_PRESUPUESTO = ["estado", "nota"] as const;
export type TipoEventoPresupuesto = (typeof TIPOS_EVENTO_PRESUPUESTO)[number];

/** Transiciones que puede hacer cualquier usuario de oficina (vendedor o admin). */
const TRANSICIONES: Record<EstadoPresupuesto, readonly EstadoPresupuesto[]> = {
  borrador: ["enviado"],
  // "borrador" = volver a corregirlo antes de reenviarlo.
  enviado: ["aceptado", "rechazado", "borrador"],
  aceptado: [],
  // El cliente lo reconsidero.
  rechazado: ["enviado"],
};

export type ContextoTransicion = {
  esAdmin: boolean;
  /** Si ya se generaron ordenes de trabajo a partir del presupuesto. */
  tieneOrdenes: boolean;
  /** Si tiene una nota de venta emitida (las anuladas no cuentan). */
  tieneNotaVenta: boolean;
  /** Si tiene facturas o notas de credito registradas. */
  tieneComprobantes: boolean;
};

/** Ya hay algo colgado del presupuesto (OT, nota de venta o factura): no se puede volver atras. */
function tieneVinculos(ctx: ContextoTransicion): boolean {
  return ctx.tieneOrdenes || ctx.tieneNotaVenta || ctx.tieneComprobantes;
}

/** Estados a los que se puede pasar desde `estado`. */
export function transicionesPermitidas(estado: EstadoPresupuesto, ctx: ContextoTransicion): EstadoPresupuesto[] {
  // Volver a borrador permite editar los items: no si ya hay algo que apunta a ellos.
  const base = TRANSICIONES[estado].filter((a) => a !== "borrador" || !tieneVinculos(ctx));
  // Solo el admin puede deshacer una aceptacion, y solo si no se arranco a producir, vender ni facturar.
  if (estado === "aceptado" && ctx.esAdmin && !tieneVinculos(ctx)) base.push("enviado");
  return base;
}

export function puedeTransicionar(de: EstadoPresupuesto, a: EstadoPresupuesto, ctx: ContextoTransicion): boolean {
  return de !== a && transicionesPermitidas(de, ctx).includes(a);
}

/** Texto del boton que lleva a cada estado. */
export const VERBO_TRANSICION: Record<EstadoPresupuesto, string> = {
  enviado: "Marcar como enviado",
  aceptado: "Aceptado por el cliente",
  rechazado: "Rechazado por el cliente",
  borrador: "Volver a borrador",
};

export type EventoPresupuestoBase = {
  tipo: TipoEventoPresupuesto;
  de: EstadoPresupuesto | null;
  a: EstadoPresupuesto | null;
  nota: string | null;
};

/** Linea legible de un evento: "Enviado → Aceptado" o la nota. */
export function describirEvento(ev: EventoPresupuestoBase): string {
  if (ev.tipo === "estado" && ev.a) {
    const de = ev.de ? ETIQUETA_ESTADO_PRESUPUESTO[ev.de] : "—";
    return `${de} → ${ETIQUETA_ESTADO_PRESUPUESTO[ev.a]}`;
  }
  return ev.nota ?? "";
}

export const notaSchema = z.string().trim().max(500, "La nota puede tener hasta 500 caracteres.");
