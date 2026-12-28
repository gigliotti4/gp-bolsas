import "server-only";
import { and, asc, desc, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientes, maquinas, ordenesTrabajo, otEtapas, otTramos, usuarios, type OtEtapa } from "@/db/schema";
import type { OtCalculo } from "@/lib/ot/calculo";
import type { OtDatos } from "@/lib/ot/input";
import type { Sector } from "@/lib/ot/opciones";
import { cargarOrden, type OrdenCompleta } from "./ordenes";
import { resumenesBobinas } from "./bobinas-datos";
import { bobinasPrevistas, usaBobinas, type ResumenBobinas } from "./ot/bobinas";

/** Etapas de una OT en orden de secuencia. */
export async function etapasDeOrden(ordenId: number): Promise<OtEtapa[]> {
  return db.select().from(otEtapas).where(eq(otEtapas.ordenId, ordenId)).orderBy(asc(otEtapas.orden));
}

/** Etapas de varias OT (para el listado), agrupadas por OT. */
export async function etapasDeOrdenes(ids: number[]): Promise<Map<number, OtEtapa[]>> {
  const mapa = new Map<number, OtEtapa[]>();
  if (ids.length === 0) return mapa;
  const filas = await db.select().from(otEtapas).where(inArray(otEtapas.ordenId, ids)).orderBy(asc(otEtapas.orden));
  for (const f of filas) {
    const lista = mapa.get(f.ordenId) ?? [];
    lista.push(f);
    mapa.set(f.ordenId, lista);
  }
  return mapa;
}

export type TareaCola = {
  etapa: OtEtapa;
  orden: {
    id: number;
    numero: string;
    trabajo: string;
    codigoInterno: string | null;
    fechaEntrega: string;
    datos: OtDatos;
    calculo: OtCalculo;
  };
  cliente: string;
  /** Maquina de la etapa: en la que se trabaja o, si no arranco, la asignada (null si no tiene o la hace un tercero). */
  maquina: string | null;
  /** Quien trabaja ahora (tramo abierto), si se cargo. */
  operario: string | null;
  /** Todas las etapas anteriores terminadas: se puede trabajar. */
  habilitada: boolean;
};

/**
 * Cola de un sector: etapas sin terminar de OT en produccion, primero las
 * urgentes y despues las de entrega mas cercana. `habilitada` dice si la etapa anterior ya termino.
 */
export async function colaSector(sector: Sector): Promise<TareaCola[]> {
  const habilitada = sql<boolean>`not exists (
    select 1 from ${otEtapas} e2
    where e2.orden_id = ${otEtapas.ordenId} and e2.orden < ${otEtapas.orden} and e2.estado <> 'terminada'
  )`;
  const filas = await db
    .select({
      etapa: otEtapas,
      ordenId: ordenesTrabajo.id,
      numero: ordenesTrabajo.numero,
      trabajo: ordenesTrabajo.trabajo,
      codigoInterno: ordenesTrabajo.codigoInterno,
      fechaEntrega: ordenesTrabajo.fechaEntrega,
      datos: ordenesTrabajo.datos,
      calculo: ordenesTrabajo.calculo,
      cliente: clientes.razonSocial,
      maquina: maquinas.nombre,
      operario: usuarios.nombre,
      habilitada,
    })
    .from(otEtapas)
    .innerJoin(ordenesTrabajo, eq(otEtapas.ordenId, ordenesTrabajo.id))
    .innerJoin(clientes, eq(ordenesTrabajo.clienteId, clientes.id))
    .leftJoin(maquinas, eq(otEtapas.maquinaId, maquinas.id))
    // Quien trabaja ahora: el operario del tramo abierto (a lo sumo uno por etapa).
    .leftJoin(otTramos, and(eq(otTramos.etapaId, otEtapas.id), isNull(otTramos.fin)))
    .leftJoin(usuarios, eq(otTramos.operarioId, usuarios.id))
    .where(and(eq(otEtapas.sector, sector), ne(otEtapas.estado, "terminada"), eq(ordenesTrabajo.estado, "en_produccion")))
    .orderBy(
      desc(sql`coalesce(${ordenesTrabajo.datos}->>'prioridad', '') = 'Urgente'`),
      asc(ordenesTrabajo.fechaEntrega),
      asc(ordenesTrabajo.numero),
    );
  return filas.map((f) => ({
    etapa: f.etapa,
    orden: {
      id: f.ordenId,
      numero: f.numero,
      trabajo: f.trabajo,
      codigoInterno: f.codigoInterno,
      fechaEntrega: f.fechaEntrega,
      datos: f.datos,
      calculo: f.calculo,
    },
    cliente: f.cliente,
    maquina: f.maquina,
    operario: f.operario,
    habilitada: Boolean(f.habilitada),
  }));
}

export type TareaCompleta = {
  etapa: OtEtapa;
  todas: OtEtapa[];
  orden: OrdenCompleta;
};

/** Una etapa con sus hermanas y la OT completa. Null si no existe. */
export async function cargarTarea(etapaId: number): Promise<TareaCompleta | null> {
  const [etapa] = await db.select().from(otEtapas).where(eq(otEtapas.id, etapaId)).limit(1);
  if (!etapa) return null;
  const [todas, orden] = await Promise.all([etapasDeOrden(etapa.ordenId), cargarOrden(etapa.ordenId)]);
  if (!orden) return null;
  return { etapa, todas, orden };
}

export type OtEnPlanta = {
  id: number;
  numero: string;
  trabajo: string;
  cliente: string;
  fechaEntrega: string;
  urgente: boolean;
  etapas: { id: number; sector: Sector; estado: OtEtapa["estado"]; maquina: string | null; problema: boolean }[];
  /** Bobinas previstas y las que lleva cada sector (null si la OT no va por bobinas). */
  bobinas: { previstas: number; resumen: ResumenBobinas } | null;
};

/** Todas las OT en produccion con sus etapas, urgentes primero y despues por entrega (para el Inicio). */
export async function ordenesEnProduccion(): Promise<OtEnPlanta[]> {
  const urgente = sql<boolean>`coalesce(${ordenesTrabajo.datos}->>'prioridad', '') = 'Urgente'`;
  const ots = await db
    .select({
      id: ordenesTrabajo.id,
      numero: ordenesTrabajo.numero,
      trabajo: ordenesTrabajo.trabajo,
      cliente: clientes.razonSocial,
      fechaEntrega: ordenesTrabajo.fechaEntrega,
      urgente,
      datos: ordenesTrabajo.datos,
    })
    .from(ordenesTrabajo)
    .innerJoin(clientes, eq(ordenesTrabajo.clienteId, clientes.id))
    .where(eq(ordenesTrabajo.estado, "en_produccion"))
    .orderBy(desc(urgente), asc(ordenesTrabajo.fechaEntrega), asc(ordenesTrabajo.numero));
  if (ots.length === 0) return [];
  const etapas = await db
    .select({
      id: otEtapas.id,
      ordenId: otEtapas.ordenId,
      sector: otEtapas.sector,
      estado: otEtapas.estado,
      problema: otEtapas.problema,
      maquina: maquinas.nombre,
    })
    .from(otEtapas)
    .leftJoin(maquinas, eq(otEtapas.maquinaId, maquinas.id))
    .where(inArray(otEtapas.ordenId, ots.map((o) => o.id)))
    .orderBy(asc(otEtapas.orden));
  const resumenes = await resumenesBobinas(ots.map((o) => o.id));
  const vacio: ResumenBobinas = { extruidas: 0, impresas: 0, consumidas: 0, kg: 0, metros: 0 };
  return ots.map(({ datos, ...o }) => ({
    ...o,
    bobinas: usaBobinas(datos) ? { previstas: bobinasPrevistas(datos), resumen: resumenes.get(o.id) ?? vacio } : null,
    etapas: etapas
      .filter((e) => e.ordenId === o.id)
      .map((e) => ({ id: e.id, sector: e.sector, estado: e.estado, maquina: e.maquina, problema: e.problema })),
  }));
}
