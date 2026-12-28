import "server-only";
import { resumenesBobinas } from "./bobinas-datos";
import { bobinasDelSector, bobinasPrevistas, textoAvanceBobinas, usaBobinas } from "./ot/bobinas";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { maquinas, otTramos, pantallas, type Pantalla } from "@/db/schema";
import { maquinaSugerida } from "./maquinas";
import { SECTORES, type EstadoEtapa, type Sector } from "./ot/opciones";
import type { MotivoParada } from "./ot/tramos";
import { etapaQueFalta } from "./pantalla";
import { colaSector, etapasDeOrdenes, type TareaCola } from "./produccion";

/** Cada cuanto se anota el ultimo acceso de una tele: la pantalla se pide cada 30 segundos. */
const ANOTAR_ACCESO_MS = 5 * 60_000;

/** La pantalla con ese codigo (ya normalizado), o null. Anota que la tele se conecto. */
export async function pantallaPorCodigo(codigo: string, ahora: Date): Promise<Pantalla | null> {
  const [p] = await db.select().from(pantallas).where(eq(pantallas.codigo, codigo)).limit(1);
  if (!p) return null;
  if (!p.ultimoAccesoEn || ahora.getTime() - p.ultimoAccesoEn.getTime() > ANOTAR_ACCESO_MS) {
    await db.update(pantallas).set({ ultimoAccesoEn: ahora }).where(eq(pantallas.id, p.id));
  }
  return p;
}

/** Si el codigo (ya normalizado) es de una pantalla. Lo pide la tele para saber si hay conexion. */
export async function existePantalla(codigo: string): Promise<boolean> {
  const r = await db.select({ id: pantallas.id }).from(pantallas).where(eq(pantallas.codigo, codigo)).limit(1);
  return r.length > 0;
}

/** Todas las pantallas, en el orden de la planta (extrusion, impresion, confeccion) y por nombre. */
export async function listarPantallas(): Promise<Pantalla[]> {
  const filas = await db.select().from(pantallas).orderBy(asc(pantallas.nombre));
  return filas.sort((a, b) => SECTORES.indexOf(a.sector) - SECTORES.indexOf(b.sector));
}

export type DatosPantalla = {
  tareas: TareaCola[];
  maquinas: { id: number; nombre: string; activa: boolean; codigo: string | null; principal: boolean; orden: number; sector: Sector }[];
  /** Por que y desde cuando esta parada cada etapa pausada (su ultimo tramo cerrado como parada). */
  pausas: Map<number, { motivo: MotivoParada | null; desde: Date | null }>;
  /** Para las que esperan: el sector anterior que falta y en que estado esta. */
  esperan: Map<number, { sector: Sector; estado: EstadoEtapa }>;
  /** Maquina de lo que esta por hacerse: la asignada o, en extrusion, la que pide la OT. */
  sugeridas: Map<number, string>;
  /** Bobinas que lleva el sector en cada tarea ("3 de 6 bobinas"), en las OT por bobinas. */
  bobinas: Map<number, string>;
};

/** Todo lo que muestra la pantalla de un sector: su cola, sus maquinas y por que esta parado cada trabajo. */
export async function datosPantalla(sector: Sector): Promise<DatosPantalla> {
  const [tareas, maqs] = await Promise.all([
    colaSector(sector),
    db
      .select({
        id: maquinas.id,
        nombre: maquinas.nombre,
        activa: maquinas.activa,
        codigo: maquinas.codigo,
        principal: maquinas.principal,
        orden: maquinas.orden,
        sector: maquinas.sector,
      })
      .from(maquinas)
      .where(eq(maquinas.sector, sector))
      .orderBy(asc(maquinas.orden), asc(maquinas.nombre)),
  ]);

  const pausadas = tareas.filter((t) => t.etapa.estado === "pausada").map((t) => t.etapa.id);
  const esperando = tareas.filter((t) => t.etapa.estado === "pendiente" && !t.habilitada);
  const [paradas, etapasPorOt] = await Promise.all([
    pausadas.length === 0
      ? []
      : db
          .select({ etapaId: otTramos.etapaId, motivo: otTramos.motivo, fin: otTramos.fin })
          .from(otTramos)
          .where(and(inArray(otTramos.etapaId, pausadas), eq(otTramos.cierre, "parada")))
          .orderBy(desc(otTramos.fin)),
    etapasDeOrdenes([...new Set(esperando.map((t) => t.orden.id))]),
  ]);

  const pausas = new Map<number, { motivo: MotivoParada | null; desde: Date | null }>();
  for (const p of paradas) if (!pausas.has(p.etapaId)) pausas.set(p.etapaId, { motivo: p.motivo, desde: p.fin });

  const esperan = new Map<number, { sector: Sector; estado: EstadoEtapa }>();
  for (const t of esperando) {
    const falta = etapaQueFalta(etapasPorOt.get(t.orden.id) ?? [], t.etapa.orden);
    if (falta) esperan.set(t.etapa.id, { sector: falta.sector, estado: falta.estado });
  }

  // Maquina de cada tarea que espera: la asignada antes de iniciar o, en extrusion, la que pide la OT.
  const sugeridas = new Map<number, string>();
  for (const t of tareas) {
    if (t.etapa.estado !== "pendiente") continue;
    if (t.maquina) {
      sugeridas.set(t.etapa.id, t.maquina);
      continue;
    }
    if (sector !== "extrusion") continue;
    const id = maquinaSugerida(maqs, sector, t.orden.datos.extrusion.maquina);
    const m = id === null ? undefined : maqs.find((x) => x.id === id);
    if (m) sugeridas.set(t.etapa.id, m.nombre);
  }

  const resumenes = await resumenesBobinas(tareas.map((t) => t.orden.id));
  // Bobinas que lleva este sector en cada tarea ("3 de 6"), solo en las OT por bobinas.
  const bobinas = new Map<number, string>();
  for (const t of tareas) {
    if (!usaBobinas(t.orden.datos)) continue;
    const r = resumenes.get(t.orden.id);
    const hechas = r ? bobinasDelSector(r, sector) : 0;
    bobinas.set(t.etapa.id, textoAvanceBobinas(hechas, bobinasPrevistas(t.orden.datos)));
  }

  return { tareas, maquinas: maqs, pausas, esperan, sugeridas, bobinas };
}
