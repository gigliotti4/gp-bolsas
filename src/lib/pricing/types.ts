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

/** Lo primero que se elige en el item. Los presupuestos viejos no la traen: ver `categoriaDe`. */
export type CategoriaItem = "bolsa" | "bobina";

/** Tipo de bolsa o bobina, de la lista del cliente. Arma la descripcion; la tarifa de confeccion sale de aca. */
export const TIPOS = ["Tubo", "Lamina", "Fuelle", "Ab 1 Lado"] as const;
export type TipoItem = (typeof TIPOS)[number];

/** Perforacion de la bolsa (los mismos valores que la OT). El riñon usa la tarifa de confeccion "Bs Riñon". */
export const PERFORACIONES_ITEM = ["Riñon", "Percha", "Circulo"] as const;
export type PerforacionItem = (typeof PERFORACIONES_ITEM)[number];

/** Pega (adhesivo) de la solapa. */
export const PEGAS_ITEM = ["Comun", "Inviolable"] as const;
export type PegaItem = (typeof PEGAS_ITEM)[number];

export interface ItemEntrada {
  /** Bolsa o bobina. Opcional solo por los items guardados antes de que existiera. */
  categoria?: CategoriaItem;
  /** Tubo, Lamina, Fuelle o Ab 1 Lado. Opcional por los items viejos (ver `tipoDe` en descripcion-item). */
  tipo?: TipoItem;
  unidadVenta: UnidadVenta;
  /**
   * Ancho del film en cm, como la medida de la OT. Ya incluye el fuelle
   * (confirmado por el cliente). En una lamina es el ancho de la lamina (una
   * sola capa: pesa la mitad que un tubo del mismo ancho).
   */
  ancho: number;
  /** Largo en cm. En una bobina es opcional (0 = sin largo). */
  largo: number;
  /** Metros de film por bobina. Se anotan; si la bobina se vende por unidad, la unidad es la bobina. */
  metrosBobina?: number;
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
  /** Extra en pesos cada 1000 m de film (se suma al costo con margen, como en el Excel). */
  extra: number;
  /** Rentabilidad por item (0.15 = 15%). */
  margen: number;
  /** Corte riñón de los items guardados antes de `perforacion` (2026-12-14). Hoy es perforacion "Riñon". */
  rinon?: boolean;
  /** Extras de confeccion, que se suman a la confeccion principal: "Conf Lateral + Percha + Pega Inviolable + Solapa". */
  perforacion?: PerforacionItem;
  pega?: PegaItem;
  solapa?: boolean;
  ultrasonido?: boolean;
  refilado?: boolean;
  /** Abierto al medio: salen dos bolsas por ancho de film (OT 07-045, 09-045, 12-003). No cambia el kg por metro. */
  abiertoMedio?: boolean;
  /** Texto libre que se agrega al final de la descripcion armada ("(OCTOGONOS IMPRESION) NARANJA"). No entra en el calculo. */
  aclaracion?: string;
  /** Metros de film a producir (el "1.000 Mts" del Excel); de ahi sale la cantidad sugerida. Sin dato = 1000. */
  metros?: number;
  /**
   * Medida del diseño impreso en cm, para el polimero (hoja Polimero del Excel).
   * Solo cuenta si el item se imprime; el polimero se cobra aparte y por unica vez.
   */
  polimero?: { ancho: number; largo: number };
}

/** Metros a producir cuando el item no los trae (el Excel arranca en 1.000 Mts). */
export const METROS_POR_DEFECTO = 1000;

/**
 * Adicionales del cotizador que suman los extras de confeccion (cada uno con
 * su tarifa). El riñon no esta: va por la tarifa de confeccion "Bs Riñon". La
 * solapa no tiene tarifa propia.
 */
export function adicionalesExtra(e: Pick<ItemEntrada, "perforacion" | "pega" | "ultrasonido" | "refilado">): string[] {
  const claves: string[] = [];
  if (e.perforacion === "Percha" || e.perforacion === "Circulo") claves.push("Perforacion");
  if (e.pega === "Comun") claves.push("P01 (Comun)");
  if (e.pega === "Inviolable") claves.push("P02 (Invio)");
  if (e.ultrasonido) claves.push("UltraSonido");
  if (e.refilado) claves.push("Refilado");
  return claves;
}

/** Categoria del item; los guardados antes de que existiera son bobina si su confeccion era "Bobina". */
export function categoriaDe(e: Pick<ItemEntrada, "categoria" | "confeccion">): CategoriaItem {
  return e.categoria ?? (e.confeccion === "Bobina" ? "bobina" : "bolsa");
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
  /** Polimero de impresion, pesos por cm2 (Datos!I45 x dolar). */
  polimeroCm2: number;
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
  /** Unidades de venta: bolsas o, en una bobina con metros, bobinas. 0 si no hay (bobina por kg sin largo ni metros). */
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
  /**
   * Cantidad aproximada para los metros a producir: unidades (enteras) o kg
   * (un decimal), segun como se vende. Opcional en los items guardados antes del 2026-12-16.
   */
  cantidadSugerida?: number;
  /** Costo del polimero en pesos (0 si no se imprime o no hay medida del diseño). No entra en el precio. */
  polimero?: number;
}

/** Error de datos de entrada o de tarifas faltantes (equivale al #N/A del Excel). */
export class PricingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PricingError";
  }
}
