import type { Sector, UnidadProducido } from "./opciones";

/**
 * Bobinas de una OT (puro, se comparte con el navegador). Extrusion carga
 * cada bobina al terminarla, impresion marca cual imprimio y confeccion cual
 * consumio. Lo producido de un tramo de extrusion o impresion es la suma de
 * sus bobinas.
 */

export type BobinaMinima = {
  id: number;
  numero: number;
  metros: number;
  kg: number;
  extrusionTramoId: number | null;
  impresaEn: Date | null;
  impresionTramoId: number | null;
  consumidaEn: Date | null;
  confeccionTramoId: number | null;
};

/** La OT se trabaja por bobinas: tiene los metros por bobina. */
export function usaBobinas(d: { extrusion: { mtsPorBobina: number | null } }): boolean {
  return (d.extrusion.mtsPorBobina ?? 0) > 0;
}

/** Bobinas que pide la OT: los metros divididos los metros por bobina, redondeado para arriba. */
export function bobinasPrevistas(d: { extrusion: { metros: number; mtsPorBobina: number | null } }): number {
  const m = d.extrusion.mtsPorBobina ?? 0;
  if (m <= 0 || d.extrusion.metros <= 0) return 0;
  return Math.ceil(d.extrusion.metros / m - 1e-9);
}

/** Valida los metros y el peso de una bobina. */
export function leerBobina(campos: { metros: number | null; kg: number | null }): { ok: true; metros: number; kg: number } | { ok: false; error: string } {
  const { metros, kg } = campos;
  if (metros === null || !Number.isFinite(metros) || metros <= 0) return { ok: false, error: "Los metros de la bobina tienen que ser mayores a 0." };
  if (kg === null || !Number.isFinite(kg) || kg <= 0) return { ok: false, error: "Pesá la bobina: el peso tiene que ser mayor a 0 kg." };
  if (metros > 1_000_000 || kg > 100_000) return { ok: false, error: "Ese número es demasiado grande. Revisalo." };
  return { ok: true, metros, kg };
}

/** Numero de la proxima bobina de la OT. */
export function siguienteNumeroBobina(bobinas: readonly { numero: number }[]): number {
  return bobinas.reduce((max, b) => Math.max(max, b.numero), 0) + 1;
}

export type ResumenBobinas = { extruidas: number; impresas: number; consumidas: number; kg: number; metros: number };

export function resumenBobinas(bobinas: readonly BobinaMinima[]): ResumenBobinas {
  return {
    extruidas: bobinas.length,
    impresas: bobinas.filter((b) => b.impresaEn !== null).length,
    consumidas: bobinas.filter((b) => b.consumidaEn !== null).length,
    kg: redondo(bobinas.reduce((s, b) => s + b.kg, 0)),
    metros: redondo(bobinas.reduce((s, b) => s + b.metros, 0)),
  };
}

/** Cuantas bobinas hizo el sector: extruidas, impresas o consumidas. */
export function bobinasDelSector(r: ResumenBobinas, sector: Sector): number {
  return sector === "extrusion" ? r.extruidas : sector === "impresion" ? r.impresas : r.consumidas;
}

/** "3 de 6 bobinas" (o "3 bobinas" si no se sabe cuantas son). */
export function textoAvanceBobinas(hechas: number, previstas: number): string {
  const palabra = (n: number) => (n === 1 ? "bobina" : "bobinas");
  return previstas > 0 ? `${hechas} de ${previstas} ${palabra(previstas)}` : `${hechas} ${palabra(hechas)}`;
}

/**
 * Lo producido por un tramo segun sus bobinas: en extrusion los kg de las
 * bobinas que salieron en el tramo; en impresion los metros (o los kg, si la
 * etapa ya venia cargandose en kg) de las que se imprimieron. Confeccion no:
 * ahi se cargan las bolsas.
 */
export function producidoPorBobinas(
  bobinas: readonly BobinaMinima[],
  tramoId: number,
  sector: Sector,
  unidadEtapa: UnidadProducido | null,
): { producido: number; unidad: UnidadProducido; cantidad: number } | null {
  if (sector === "extrusion") {
    const del = bobinas.filter((b) => b.extrusionTramoId === tramoId);
    return { producido: redondo(del.reduce((s, b) => s + b.kg, 0)), unidad: "kg", cantidad: del.length };
  }
  if (sector === "impresion") {
    const del = bobinas.filter((b) => b.impresionTramoId === tramoId);
    const enKg = unidadEtapa === "kg";
    return {
      producido: redondo(del.reduce((s, b) => s + (enKg ? b.kg : b.metros), 0)),
      unidad: enKg ? "kg" : "m",
      cantidad: del.length,
    };
  }
  return null;
}

/**
 * Si al cerrar el tramo lo producido sale de las bobinas o se escribe a mano
 * (null). La misma regla para el servidor, la tablet, el detalle de la OT y la
 * tele. A mano: confeccion, las OT sin metros por bobina, las etapas sin tramo
 * abierto (p. ej. la extrusion de un tercero que entro desde Asana: no hay donde
 * cargar bobinas) y la impresion de una OT que no tiene ninguna bobina cargada
 * (la extrusion se termino sin ellas).
 */
export function cargaPorBobinas(p: {
  datos: { extrusion: { mtsPorBobina: number | null } };
  /** Todas las de la OT. */
  bobinas: readonly BobinaMinima[];
  sector: Sector;
  tramoAbiertoId: number | null;
  unidadEtapa: UnidadProducido | null;
}): { producido: number; unidad: UnidadProducido; cantidad: number } | null {
  if (p.tramoAbiertoId === null || !usaBobinas(p.datos)) return null;
  if (p.sector === "impresion" && p.bobinas.length === 0) return null;
  return producidoPorBobinas(p.bobinas, p.tramoAbiertoId, p.sector, p.unidadEtapa);
}

/**
 * Tramos cuyo producido es la suma de sus bobinas (los de confeccion no: ahi se
 * cargan las bolsas). Lo producido se corrige en la bobina, no en el tramo.
 */
export function tramosConBobinas(bobinas: readonly Pick<BobinaMinima, "extrusionTramoId" | "impresionTramoId">[]): Set<number> {
  return new Set(bobinas.flatMap((b) => [b.extrusionTramoId, b.impresionTramoId]).filter((id): id is number => id !== null));
}

/**
 * Lo producido del tramo cerrado y de su etapa despues de corregir o borrar una
 * bobina. A la etapa va solo lo que el tramo cambio de verdad: si su carga ya se
 * habia borrado o bajado a mano, no se descuenta dos veces. Null: no cambia nada.
 */
export function ajusteTramoCerrado(
  tramo: number | null,
  etapa: number | null,
  delta: number,
): { tramo: number; etapa: number } | null {
  const nuevo = Math.max(0, redondo((tramo ?? 0) + delta));
  const real = redondo(nuevo - (tramo ?? 0));
  if (real === 0) return null;
  return { tramo: nuevo, etapa: Math.max(0, redondo((etapa ?? 0) + real)) };
}

/** Bobinas que el sector puede marcar: impresion las extruidas sin imprimir; confeccion las listas (impresas si hay impresion) sin consumir. */
export function bobinasParaMarcar<B extends BobinaMinima>(bobinas: readonly B[], sector: "impresion" | "confeccion", conImpresion: boolean): B[] {
  return bobinas
    .filter((b) => (sector === "impresion" ? b.impresaEn === null : b.consumidaEn === null && (!conImpresion || b.impresaEn !== null)))
    .sort((a, b) => a.numero - b.numero);
}

const redondo = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Kg teoricos de una bobina por sus metros reales: los kg que pide la OT por
 * metro de film (la formula del Excel, ancho x micrones x metros x coeficiente).
 * Null si la OT no tiene kg o metros para comparar.
 */
export function kgTeoricoBobina(kgTotalOt: number, metrosOt: number, metrosBobina: number): number | null {
  if (!(kgTotalOt > 0) || !(metrosOt > 0) || !(metrosBobina > 0)) return null;
  return (kgTotalOt / metrosOt) * metrosBobina;
}

/**
 * Diferencia entre el peso real (bruto, con el cono: se vende como plastico) y
 * el teorico. Solo informa: sin tolerancias aprobadas por Produccion no se
 * marca nada como defecto.
 */
export function diferenciaBobina(kgReal: number, kgTeorico: number | null): { kg: number; fraccion: number } | null {
  if (kgTeorico === null || kgTeorico <= 0) return null;
  const kg = redondo(kgReal - kgTeorico);
  return { kg, fraccion: kg / kgTeorico };
}
