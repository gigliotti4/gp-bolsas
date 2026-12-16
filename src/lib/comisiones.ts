import { CANALES_VENTA, ETIQUETA_CANAL, type Canal } from "./canales";
import { parsearNumero } from "./clientes-campos";

/**
 * Comisiones de los vendedores. La regla no depende del vendedor sino del canal por
 * el que llego el cliente, y cambia entre la primera compra del cliente y las
 * siguientes (ej.: Instagram 1,5 % la primera, 1 % despues). Puro, sin base.
 * Los canales viven en `canales.ts` (sin imports) para evitar ciclos con el schema.
 */

export { CANALES_VENTA, ETIQUETA_CANAL, type Canal };

/** Porcentajes como fraccion (0.015 = 1,5 %). */
export type ReglaComision = { primera: number; siguientes: number };
export type ReglasComision = Record<Canal, ReglaComision>;

export const REGLAS_CERO: ReglasComision = {
  propio: { primera: 0, siguientes: 0 },
  gpbolsas: { primera: 0, siguientes: 0 },
  instagram: { primera: 0, siguientes: 0 },
  web: { primera: 0, siguientes: 0 },
};

/** Completa con 0 los canales que falten (filas que todavia no se guardaron). */
export function completarReglas(filas: { canal: string; primera: number; siguientes: number }[]): ReglasComision {
  const reglas: ReglasComision = { ...REGLAS_CERO };
  for (const f of filas) {
    if ((CANALES_VENTA as readonly string[]).includes(f.canal)) {
      reglas[f.canal as Canal] = { primera: f.primera, siguientes: f.siguientes };
    }
  }
  return reglas;
}

/** "1,5" -> 0.015. Null si no es un porcentaje entre 0 y 100. Vacio cuenta como 0. */
export function porcentajeAFraccion(texto: string): number | null {
  const n = parsearNumero(texto) ?? 0;
  if (Number.isNaN(n) || n < 0 || n > 100) return null;
  return Math.round(n * 10000) / 1_000_000;
}

/** 0.015 -> "1,5" para mostrar en un campo. */
export function fraccionAPorcentaje(f: number): string {
  return String(Math.round(f * 10000) / 100).replace(".", ",");
}

/**
 * Es la primera compra del cliente si no tiene presupuestos aceptados anteriores en
 * el sistema ni ventas registradas en el sistema anterior (`fechaUltimaVenta` importada).
 */
export function esPrimeraCompra(ctx: { aceptadosAnteriores: number; fechaUltimaVenta: string | null }): boolean {
  return ctx.aceptadosAnteriores === 0 && ctx.fechaUltimaVenta === null;
}

export type ComisionCalculada = {
  canal: Canal;
  primeraCompra: boolean;
  /** Fraccion aplicada (0.015). */
  porcentaje: number;
  /** Base: lo facturado del presupuesto, neto sin IVA (las notas de credito restan). */
  base: number;
  monto: number;
  /** Ej.: "Instagram, primera compra". */
  detalle: string;
};

/** Comision que corresponde a una venta; null si el cliente no tiene canal cargado. */
export function calcularComision(ctx: {
  canal: string | null;
  primeraCompra: boolean;
  reglas: ReglasComision;
  base: number;
}): ComisionCalculada | null {
  if (!ctx.canal || !(CANALES_VENTA as readonly string[]).includes(ctx.canal)) return null;
  const canal = ctx.canal as Canal;
  const porcentaje = ctx.primeraCompra ? ctx.reglas[canal].primera : ctx.reglas[canal].siguientes;
  return {
    canal,
    primeraCompra: ctx.primeraCompra,
    porcentaje,
    base: ctx.base,
    monto: Math.round(Math.max(ctx.base, 0) * porcentaje * 100) / 100,
    detalle: `${ETIQUETA_CANAL[canal].split(" (")[0]}, ${ctx.primeraCompra ? "primera compra" : "compra siguiente"}`,
  };
}
