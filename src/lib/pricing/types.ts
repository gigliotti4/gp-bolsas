/**
 * Tipos del motor de cotizacion de GP Bolsas.
 *
 * Todo el calculo se hace "por 1000 metros de film" y despues se reparte por
 * unidad o por kg, igual que la planilla Excel original (hoja Calculo).
 * Los importes son en pesos (ARS) y no se redondean dentro del motor.
 */

/** Condiciones de venta, con los nombres que usa el Excel (Calculo!AE2:AJ2). */
export const CONDICIONES = [
  "Costo",
  "Reventa",
  "Contado",
  "30 dias",
  "60 dias",
  "90 dias",
] as const;
export type Condicion = (typeof CONDICIONES)[number];

/** Se vende por unidad (bolsa) o por kilo de film. */
export type UnidadVenta = "Unid" | "Kg";

export interface ItemEntrada {
  unidadVenta: UnidadVenta;
  /** Ancho en cm. Ya incluye el fuelle (confirmado por el cliente). */
  ancho: number;
  /** Largo en cm. */
  largo: number;
  /** Fuelle en cm. Es informativo: NO entra en el calculo de kg. */
  fuelle?: number;
  /** Espesor en micrones. */
  micrones: number;
  /** "B/D", "A/D", "P/P", "Rec Tuti", "Rec. Bco", "Rec. Color". */
  material: string;
  /** Porcentaje de master (0.07 = 7%). */
  masterPct: number;
  /** Color del master: "Cristal", "Natural", "Bco", "Negro", "Color", "Bio". */
  colorMaster: string;
  /** Cantidad de colores de impresion (0 a 6). */
  colores: number;
  /** Caras impresas (1 o 2). */
  caras: number;
  /** Tipo de confeccion: "Bs Rinon", "Bs C/Fuelle", etc. Vacio = sin confeccion. */
  confeccion: string;
  /** Adicional: "Lateral", "Camiseta", "P01 (Comun)", etc. Vacio = ninguno. */
  adicional: string;
  /** Extra en pesos, se suma una sola vez al total. */
  extra: number;
  /** Rentabilidad por item (0.15 = 15%). */
  margen: number;
}

/** Tarifas ya convertidas a pesos. Las arma tarifas.ts a partir de dolares. */
export interface Tarifas {
  dolar: number;
  /** Costo fijo sobre el costo con margen (0.04 = 4%). */
  costoFijo: number;
  /** Multiplicador de IVA sobre el material cuando la venta es "Sin Factura". */
  ivaMaterial: number;
  /** Pegado manual, pesos cada 1000 unidades. */
  pegadoPor1000u: number;
  /** Coeficiente de kg por (cm de ancho x micron), por material. */
  coefMaterial: Record<string, number>;
  /** Precio de la materia prima en pesos por kg. */
  precioMaterialKg: Record<string, number>;
  /** Fason de extrusion, pesos por kg. */
  fasonMenos20Kg: number;
  fasonMas20Kg: number;
  /** Impresion, pesos por 1000 m y por cara, segun cantidad de colores. */
  impresionPor1000m: Record<number, number>;
  /** Master, pesos por kg, segun color. */
  masterKg: Record<string, number>;
  /** Confeccion, pesos cada 1000 unidades, segun tipo. */
  confeccionPor1000u: Record<string, number>;
  /** Adicionales, pesos por 1000 m de film, segun tipo. */
  adicional: Record<string, number>;
  /** Multiplicadores de condicion de venta. */
  multUnidad: Record<Condicion, number>;
  multKg: Record<Condicion, number>;
}

export interface OpcionesCalculo {
  /** "Con Factura" no suma IVA al material (el IVA de compra es credito fiscal). */
  conFactura: boolean;
}

export interface Desglose {
  material: number;
  fason: number;
  impresion: number;
  master: number;
  confeccion: number;
  pegado: number;
  adicionales: number;
}

export interface ResultadoItem {
  kgPor1000m: number;
  unidPor1000m: number;
  desglose: Desglose;
  /** Suma del desglose (AE:AK del Excel). */
  subtotal: number;
  /** Subtotal + margen + extra, sin costo fijo (AL del Excel). */
  costoConMargen: number;
  /** Total por 1000 m: margen + costo fijo + extra (AM del Excel). */
  total: number;
  /** Precio por unidad, segun condicion de venta. */
  precioUnidad: Record<Condicion, number>;
  /** Precio por kg, segun condicion de venta. */
  precioKg: Record<Condicion, number>;
}

/** Error de datos de entrada o de tarifas faltantes (equivale al #N/A del Excel). */
export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingError";
  }
}
