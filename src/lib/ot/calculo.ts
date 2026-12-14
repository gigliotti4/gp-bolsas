import type { OtDatos } from "./input";
import { COEF_MATERIAL_OT } from "./opciones";

/**
 * Formulas de la hoja "OT Produccion" del Excel. Cada campo indica la celda
 * de origen. Los tiempos estan en minutos; nada se redondea aca.
 */
export interface OtCalculo {
  /** E1: kg de film a extruir. */
  kgTotal: number;
  /** G17: metros / metros por bobina. */
  totalBobinas: number;
  /** G19: kg de material virgen (total menos lineal y master). */
  kgMaterial: number;
  /** G21. */
  kgLineal: number;
  /** G23. */
  kgMaster: number;
  /** B58. */
  kgPorBobina: number;
  /** F68. */
  tiempoExtrusionMin: number;
  /** K39: montaje de cilindros. */
  tiempoMontadoMin: number;
  /** K40. */
  tiempoImpresionMin: number;
  /** O39. */
  tiempoImpresionTotalMin: number;
  /** H51: bolsas por vuelta ("Continuo" = 1). */
  posturasEfectivas: number;
  /** H52: 2 si la bolsa va abierta al medio. */
  factorMedio: 1 | 2;
  /** I45: ancho de la bolsa en cm. */
  ancho: number;
  /** K45: largo de la bolsa en cm (el cargado a mano o, si no hay, cilindro / posturas); null si no hay confeccion ni largo. */
  largo: number | null;
  /** L45. */
  bolsasAprox: number;
  /** O57. */
  tiempoConfeccionMin: number;
  /** H59: kg del paquete individual. */
  kgPorPaqueteInd: number;
  /** N64: kg por paquete segun el tipo de embalaje (Bolsa o Bobina). */
  kgPorPaqueteEmbalaje: number;
  /** N67. */
  totalPaquetesGde: number;
  /** N68. */
  kgPorPaqueteGde: number;
  /** S73: extrusion + impresion + confeccion. */
  tiempoTotalMin: number;
}

/** Division que devuelve 0 en vez de infinito, como los IF(x=0,"0",...) del Excel. */
export const div = (a: number, b: number): number => (b === 0 ? 0 : a / b);

export function calcularOt(d: OtDatos): OtCalculo {
  const e = d.extrusion;
  const i = d.impresion;
  const c = d.confeccion;
  const r = d.rendimientos;

  // E1: (medida x micronaje x metros / 1000) x coeficiente; la lamina es una sola capa.
  const coef = e.material ? COEF_MATERIAL_OT[e.material] : 0;
  const base = (e.medida * e.micronaje * e.metros) / 1000 * coef;
  const kgTotal = e.metros === 0 ? 0 : e.bobinaTipo === "Lamina" ? base / 2 : base;

  const totalBobinas = div(e.metros, e.mtsPorBobina ?? 0);
  const kgLineal = (kgTotal * e.pctLineal) / 100;
  const kgMaster = (kgTotal * e.pctMaster) / 100;
  const kgMaterial = kgTotal - kgLineal - kgMaster;
  const kgPorBobina = div(kgTotal, totalBobinas);
  const tiempoExtrusionMin = div(kgTotal, r.kgPorHoraExtrusion) * 60;

  const tiempoMontadoMin = i.colores * r.minPorColorMontaje;
  // Sin colores no hay impresion: el Excel da 00:00:00 (OT 12-030 Tidar).
  const tiempoImpresionMin = i.colores === 0 ? 0 : (e.metros * (i.caras * r.minPorCaraCada1000m)) / 1000;
  const tiempoImpresionTotalMin = tiempoMontadoMin + tiempoImpresionMin;

  const posturasEfectivas = i.posturas ?? 1;
  const factorMedio: 1 | 2 = c.abierto === "Medio" ? 2 : 1;
  const ancho = e.medida / factorMedio;
  const hayConfeccion = c.tipo !== "Sin Confeccion";
  // El largo cargado manda; si no hay, sale del cilindro. En 109 de las 738 OT
  // de 2026 el largo se piso a mano con el de la bolsa (01-004: cilindro 30, largo 25).
  const largo = !hayConfeccion ? null : c.largo ? c.largo : i.cilindro ? i.cilindro / posturasEfectivas : null;

  // Bolsas: la cuenta fisica (el largo ya es por bolsa).
  const unidBase = largo ? (e.metros / largo) * 100 : 0;
  const bolsasAprox = unidBase * factorMedio;
  const pistas = c.pista === "Doble" ? 2 : 1;
  // O57: el tiempo de confeccion si se multiplica por las posturas, como en el
  // Excel (confirmado por la fabrica el 2026-12-14; OT 12-032 Extender: 8:00 h).
  const tiempoConfeccionMin = (div(unidBase, r.unidPorMinutoConfeccion) * posturasEfectivas) / pistas;

  const kgPorBolsa = div(kgTotal, bolsasAprox);
  const kgPorPaqueteInd = kgPorBolsa * r.unidPaqueteInd;
  const kgPorPaqueteEmbalaje = d.embalaje.tipo === "Bolsa" ? kgPorPaqueteInd : kgPorBobina;
  const totalPaquetesGde = div(bolsasAprox, r.unidPaqueteGde);
  const kgPorPaqueteGde = kgPorBolsa * r.unidPaqueteGde;

  return {
    kgTotal,
    totalBobinas,
    kgMaterial,
    kgLineal,
    kgMaster,
    kgPorBobina,
    tiempoExtrusionMin,
    tiempoMontadoMin,
    tiempoImpresionMin,
    tiempoImpresionTotalMin,
    posturasEfectivas,
    factorMedio,
    ancho,
    largo,
    bolsasAprox,
    tiempoConfeccionMin,
    kgPorPaqueteInd,
    kgPorPaqueteEmbalaje,
    totalPaquetesGde,
    kgPorPaqueteGde,
    tiempoTotalMin: tiempoExtrusionMin + tiempoImpresionTotalMin + tiempoConfeccionMin,
  };
}
