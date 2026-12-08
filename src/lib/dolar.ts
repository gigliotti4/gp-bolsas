import "server-only";
import { desc } from "drizzle-orm";
import { db } from "@/db";
import { cotizacionesDolar, type CotizacionDolar } from "@/db/schema";
import { traerCotizacion } from "./dolar-fuentes";

/** Cuanto tiempo se reutiliza una cotizacion antes de pedir otra. */
const VIGENCIA_MS = 5 * 60 * 1000;
/** Pasado este tiempo sin poder actualizar, se avisa que el dato esta viejo. */
const VIEJO_MS = 24 * 60 * 60 * 1000;

export type DolarActual = {
  venta: number;
  compra: number | null;
  fuente: "bna" | "dolarapi" | "manual";
  /** Cuando lo informo la fuente (texto de la fuente). */
  fechaFuente: string | null;
  /** Cuando lo consulto este sistema por ultima vez. */
  obtenidoEn: Date | null;
  /** true si no se pudo refrescar y se usa un valor de mas de 24 hs. */
  desactualizado: boolean;
};

async function ultimaGuardada(): Promise<CotizacionDolar | undefined> {
  const [fila] = await db
    .select()
    .from(cotizacionesDolar)
    .orderBy(desc(cotizacionesDolar.obtenidoEn))
    .limit(1);
  return fila;
}

/**
 * Dolar oficial vendedor del Banco Nacion. Usa la ultima cotizacion guardada
 * si tiene menos de 5 minutos; si no, consulta al BNA (con respaldo) y la
 * guarda. Si no hay conexion devuelve la ultima conocida; null si nunca hubo.
 */
export async function obtenerDolarBna(forzar = false): Promise<DolarActual | null> {
  const previa = await ultimaGuardada();
  const fresca = !forzar && previa && Date.now() - previa.obtenidoEn.getTime() < VIGENCIA_MS;

  if (!fresca) {
    const nueva = await traerCotizacion();
    if (nueva) {
      const [fila] = await db
        .insert(cotizacionesDolar)
        .values({
          compra: nueva.compra,
          venta: nueva.venta,
          fuente: nueva.fuente,
          fechaFuente: nueva.fechaFuente,
        })
        .returning();
      return aDolarActual(fila);
    }
  }
  return previa ? aDolarActual(previa) : null;
}

function aDolarActual(f: CotizacionDolar): DolarActual {
  return {
    venta: f.venta,
    compra: f.compra,
    fuente: f.fuente,
    fechaFuente: f.fechaFuente,
    obtenidoEn: f.obtenidoEn,
    desactualizado: Date.now() - f.obtenidoEn.getTime() > VIEJO_MS,
  };
}

/**
 * Dolar con el que se cotiza: el manual si el duenio lo eligio, o el del BNA.
 * Si el modo es BNA y no hay ninguna cotizacion disponible, cae al manual
 * guardado en los parametros.
 */
export async function dolarEfectivo(
  modo: "bna" | "manual",
  manual: number,
): Promise<DolarActual> {
  if (modo === "bna") {
    const bna = await obtenerDolarBna();
    if (bna) return bna;
  }
  return {
    venta: manual,
    compra: null,
    fuente: "manual",
    fechaFuente: null,
    obtenidoEn: null,
    desactualizado: false,
  };
}
