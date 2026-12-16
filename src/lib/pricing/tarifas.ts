import type { Condicion, Tarifas } from "./types";

/** Precio en dolares con un recargo (0.03 = 3%), como las columnas B/C/D de Datos. */
export interface UsdConRecargo {
  usd: number;
  recargo: number;
}

/**
 * Parametros tal como se cargan hoy en la hoja "Datos" del Excel: la mayoria
 * en dolares con un recargo. tarifasDesdeUsd() los pasa a pesos con el dolar
 * del dia, igual que Calculo!T3:T73.
 */
export interface ParametrosUsd {
  costoFijo: number;
  ivaMaterial: number;
  pegadoPor1000u: number;
  coefMaterial: Record<string, number>;
  /** Materiales virgenes en USD/kg. */
  materialUsd: Record<string, UsdConRecargo>;
  /** Reciclados: variacion respecto del precio de "B/D" (-0.45 = 45% menos). */
  recicladoVsBD: Record<string, number>;
  fasonMenos20: UsdConRecargo;
  fasonMas20: UsdConRecargo;
  /** Impresion en USD por 1000 m, por cantidad de colores. */
  impresionUsd: Record<number, UsdConRecargo>;
  /** Master en USD/kg por color. */
  masterUsd: Record<string, UsdConRecargo>;
  /** Pegamentos en USD (entran como adicionales: P01 y P02). */
  pegaComunUsd: UsdConRecargo;
  pegaInviolableUsd: UsdConRecargo;
  /** Tarifas ya expresadas en pesos. */
  confeccionPor1000u: Record<string, number>;
  adicionalPesos: Record<string, number>;
  multUnidad: Record<Condicion, number>;
  multKg: Record<Condicion, number>;
  /** Polimero de impresion en USD por cm2 (Datos!G45:H45). Los parametros guardados antes del 2026-12-16 no lo traen: va el de defecto. */
  polimeroCm2?: UsdConRecargo;
}

/** Polimero del Excel: U$S 0,055 el cm2 con 32% de recargo (Datos!G45:I45). */
export const POLIMERO_CM2_DEFECTO: UsdConRecargo = { usd: 0.055, recargo: 0.32 };

const conRecargo = (p: UsdConRecargo) => p.usd * (1 + p.recargo);

/**
 * Valores de la hoja Datos del Excel (diciembre 2026).
 *
 * ATENCION: en el Excel las tarifas de confeccion y los adicionales de
 * Lateral/Camiseta/etc. estan en $0 en las 4 cotizaciones de ejemplo, asi que
 * hoy se cotiza sin ese costo. Quedan en 0 hasta que el dueno confirme.
 */
export const PARAMETROS_USD_DEFECTO: ParametrosUsd = {
  costoFijo: 0.04,
  ivaMaterial: 1.21,
  pegadoPor1000u: 600,
  coefMaterial: {
    "B/D": 0.0184,
    "A/D": 0.0192,
    "P/P": 0.018,
    "Rec Tuti": 0.0184,
    "Rec. Bco": 0.0184,
    "Rec. Color": 0.0184,
  },
  materialUsd: {
    "B/D": { usd: 2.6, recargo: 0.03 },
    "A/D": { usd: 2.7, recargo: 0.03 },
    "P/P": { usd: 4.1, recargo: 0.03 },
  },
  recicladoVsBD: {
    "Rec Tuti": -0.45,
    "Rec. Bco": -0.1,
    "Rec. Color": -0.15,
  },
  fasonMenos20: { usd: 0.9, recargo: 0.02 },
  fasonMas20: { usd: 0.75, recargo: 0.02 },
  impresionUsd: {
    1: { usd: 23.43, recargo: 0.03 },
    2: { usd: 25.77, recargo: 0.03 },
    3: { usd: 30.73, recargo: 0.03 },
    4: { usd: 35, recargo: 0.03 },
    5: { usd: 39, recargo: 0.03 },
    6: { usd: 45, recargo: 0.03 },
  },
  masterUsd: {
    Bco: { usd: 10, recargo: 0.03 },
    Negro: { usd: 10, recargo: 0.03 },
    Color: { usd: 18, recargo: 0.03 },
    Bio: { usd: 25, recargo: 0.05 },
  },
  pegaComunUsd: { usd: 18, recargo: 0.03 },
  pegaInviolableUsd: { usd: 60, recargo: 0.03 },
  confeccionPor1000u: {
    "Bs Tubo": 0,
    "Bs Riñon": 0,
    "Bs C/Fuelle": 0,
    "P/Blister": 0,
    "C/Fuelle Americ": 0,
    "Ab 1/Lado": 0,
    "Ab 1/L+Ref 4cm": 0,
    "Ab/Medio": 0,
    Bobina: 0,
    "Man-01": 750,
    "Man-02": 900,
  },
  adicionalPesos: {
    Tubo: 0,
    Fondo: 0,
    Lateral: 0,
    Arranque: 0,
    Camiseta: 0,
    Lamina: 0,
    Thermocontraible: 0,
    Refilado: 0,
    Troquelado: 0,
    "Fondo S/Soldar": 0,
    UltraSonido: 300,
    Perforacion: 300,
    "Ultra + Perf": 600,
    "UP-P02": 65500,
  },
  multUnidad: {
    Costo: 1,
    Reventa: 1.2,
    Contado: 1.28,
    "30 dias": 1.34,
    "60 dias": 1.38,
    "90 dias": 1.43,
  },
  multKg: {
    Costo: 1,
    Reventa: 1.023,
    Contado: 1.067,
    "30 dias": 1.12,
    "60 dias": 1.153,
    "90 dias": 1.195,
  },
  polimeroCm2: POLIMERO_CM2_DEFECTO,
};

/** Convierte los parametros en dolares a las tarifas en pesos que usa el motor. */
export function tarifasDesdeUsd(p: ParametrosUsd, dolar: number): Tarifas {
  const precioMaterialKg: Record<string, number> = {};
  for (const [nombre, v] of Object.entries(p.materialUsd)) {
    precioMaterialKg[nombre] = conRecargo(v) * dolar;
  }
  const bd = precioMaterialKg["B/D"];
  for (const [nombre, variacion] of Object.entries(p.recicladoVsBD)) {
    precioMaterialKg[nombre] = bd * (1 + variacion);
  }

  const impresionPor1000m: Record<number, number> = { 0: 0 };
  for (const [colores, v] of Object.entries(p.impresionUsd)) {
    impresionPor1000m[Number(colores)] = conRecargo(v) * dolar;
  }

  const masterKg: Record<string, number> = { Cristal: 0, Natural: 0 };
  for (const [color, v] of Object.entries(p.masterUsd)) {
    masterKg[color] = conRecargo(v) * dolar;
  }

  const p01 = conRecargo(p.pegaComunUsd) * dolar;
  const p02 = conRecargo(p.pegaInviolableUsd) * dolar;
  const ultra = p.adicionalPesos["UltraSonido"] ?? 0;
  const perf = p.adicionalPesos["Perforacion"] ?? 0;
  const adicional: Record<string, number> = {
    ...p.adicionalPesos,
    "P01 (Comun)": p01,
    "P02 (Invio)": p02,
    "UP-P01": p01 + ultra + perf,
  };

  return {
    dolar,
    costoFijo: p.costoFijo,
    ivaMaterial: p.ivaMaterial,
    pegadoPor1000u: p.pegadoPor1000u,
    coefMaterial: p.coefMaterial,
    precioMaterialKg,
    fasonMenos20Kg: conRecargo(p.fasonMenos20) * dolar,
    fasonMas20Kg: conRecargo(p.fasonMas20) * dolar,
    impresionPor1000m,
    masterKg,
    confeccionPor1000u: p.confeccionPor1000u,
    adicional,
    multUnidad: p.multUnidad,
    multKg: p.multKg,
    polimeroCm2: conRecargo(p.polimeroCm2 ?? POLIMERO_CM2_DEFECTO) * dolar,
  };
}
