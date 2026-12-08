import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { parametrosCosto, usuarios, type ParametrosCostoFila } from "@/db/schema";
import { dolarEfectivo, type DolarActual } from "./dolar";
import { tarifasDesdeUsd } from "./pricing/tarifas";
import type { Tarifas } from "./pricing/types";

/** Version vigente de los parametros de costo (la mas reciente). */
export async function parametrosVigentes(): Promise<ParametrosCostoFila> {
  const [fila] = await db.select().from(parametrosCosto).orderBy(desc(parametrosCosto.id)).limit(1);
  if (!fila) throw new Error("No hay parametros de costo cargados. Ejecutar npm run db:seed.");
  return fila;
}

export type ContextoCotizacion = {
  parametros: ParametrosCostoFila;
  dolar: DolarActual;
  /** Tarifas en pesos, listas para el motor. */
  tarifas: Tarifas;
};

/** Parametros + dolar del momento + tarifas resueltas: todo lo que necesita cotizar. */
export async function contextoCotizacion(): Promise<ContextoCotizacion> {
  const parametros = await parametrosVigentes();
  const dolar = await dolarEfectivo(parametros.dolarModo, parametros.dolar);
  return { parametros, dolar, tarifas: tarifasDesdeUsd(parametros.datos, dolar.venta) };
}

export type VersionParametros = {
  id: number;
  creadoEn: Date;
  motivo: string | null;
  autor: string | null;
};

export async function historialParametros(limite = 15): Promise<VersionParametros[]> {
  return db
    .select({
      id: parametrosCosto.id,
      creadoEn: parametrosCosto.creadoEn,
      motivo: parametrosCosto.motivo,
      autor: usuarios.nombre,
    })
    .from(parametrosCosto)
    .leftJoin(usuarios, eq(parametrosCosto.creadoPor, usuarios.id))
    .orderBy(desc(parametrosCosto.id))
    .limit(limite);
}

/** Version serializable del contexto, para pasarlo al navegador (editor con precio en vivo). */
export type ContextoPublico = {
  parametrosId: number;
  dolar: {
    venta: number;
    fuente: DolarActual["fuente"];
    fechaFuente: string | null;
    obtenidoEn: string | null;
    desactualizado: boolean;
  };
  tarifas: Tarifas;
};

export function aContextoPublico(c: ContextoCotizacion): ContextoPublico {
  return {
    parametrosId: c.parametros.id,
    dolar: {
      venta: c.dolar.venta,
      fuente: c.dolar.fuente,
      fechaFuente: c.dolar.fechaFuente,
      obtenidoEn: c.dolar.obtenidoEn ? c.dolar.obtenidoEn.toISOString() : null,
      desactualizado: c.dolar.desactualizado,
    },
    tarifas: c.tarifas,
  };
}
