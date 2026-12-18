import "server-only";
import { and, asc, eq, gte, isNull, lt, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { maquinas, ordenesTrabajo, otEtapas, otTramos, usuarios, type OtTramo } from "@/db/schema";
import type { Sector } from "./ot/opciones";
import type { PlanTramos, TramoAbierto } from "./ot/tramos";

/** `db` o la transaccion en curso: los tramos se guardan junto con el cambio de la etapa. */
type Ejecutor = Pick<typeof db, "select" | "insert" | "update">;

/** Otra tablet cerro el tramo mientras tanto: la action deshace todo y pide recargar. */
export class TramoCambio extends Error {}

/** El tramo abierto de la etapa (la maquina sigue trabajando), o null. */
export async function tramoAbierto(ejecutor: Ejecutor, etapaId: number): Promise<TramoAbierto | null> {
  const [t] = await ejecutor
    .select({ id: otTramos.id, inicio: otTramos.inicio, maquinaId: otTramos.maquinaId, operarioId: otTramos.operarioId })
    .from(otTramos)
    .where(and(eq(otTramos.etapaId, etapaId), isNull(otTramos.fin)))
    .limit(1);
  return t ?? null;
}

/** Cierra y abre los tramos que dice el plan (ver `planTramos`). */
export async function guardarPlanTramos(ejecutor: Ejecutor, etapaId: number, plan: PlanTramos): Promise<void> {
  const c = plan.cerrar;
  if (c) {
    const datos = {
      fin: c.fin,
      producido: c.producido,
      unidad: c.unidad,
      scrap: c.scrap,
      cierre: c.cierre,
      motivo: c.motivo,
      nota: c.nota,
    };
    if (c.id !== null) {
      const filas = await ejecutor
        .update(otTramos)
        .set(datos)
        .where(and(eq(otTramos.id, c.id), isNull(otTramos.fin)))
        .returning({ id: otTramos.id });
      if (filas.length === 0) throw new TramoCambio();
    } else {
      // Etapa iniciada antes de registrar tramos (o carga al terminar una pausada): se guarda ya cerrado.
      await ejecutor.insert(otTramos).values({ etapaId, inicio: c.inicio, maquinaId: c.maquinaId, operarioId: c.operarioId, ...datos });
    }
  }
  if (plan.abrir) {
    await ejecutor.insert(otTramos).values({ etapaId, ...plan.abrir });
  }
}

export type TramoConNombres = OtTramo & {
  maquina: string | null;
  operario: string | null;
  sector: Sector;
  ordenId: number;
  numeroOt: string;
};

async function tramosDonde(filtro: SQL): Promise<TramoConNombres[]> {
  const filas = await db
    .select({
      t: otTramos,
      maquina: maquinas.nombre,
      operario: usuarios.nombre,
      sector: otEtapas.sector,
      ordenId: otEtapas.ordenId,
      numeroOt: ordenesTrabajo.numero,
    })
    .from(otTramos)
    .innerJoin(otEtapas, eq(otTramos.etapaId, otEtapas.id))
    .innerJoin(ordenesTrabajo, eq(otEtapas.ordenId, ordenesTrabajo.id))
    .leftJoin(maquinas, eq(otTramos.maquinaId, maquinas.id))
    .leftJoin(usuarios, eq(otTramos.operarioId, usuarios.id))
    .where(filtro)
    .orderBy(asc(otTramos.inicio), asc(otTramos.id));
  return filas.map((f) => ({ ...f.t, maquina: f.maquina, operario: f.operario, sector: f.sector, ordenId: f.ordenId, numeroOt: f.numeroOt }));
}

/** Tramos de una etapa, con el nombre de la maquina y del operario, del mas viejo al mas nuevo. */
export function tramosDeEtapa(etapaId: number): Promise<TramoConNombres[]> {
  return tramosDonde(eq(otTramos.etapaId, etapaId));
}

/** Tramos de todas las etapas de una OT. */
export function tramosDeOrden(ordenId: number): Promise<TramoConNombres[]> {
  return tramosDonde(eq(otEtapas.ordenId, ordenId));
}

/**
 * Tramos que tocan el lapso [desde, hasta): los que empezaron antes de `hasta`
 * y siguen abiertos o terminaron desde `desde` (para el tablero de control).
 */
export function tramosEntre(desde: Date, hasta: Date): Promise<TramoConNombres[]> {
  return tramosDonde(and(lt(otTramos.inicio, hasta), or(isNull(otTramos.fin), gte(otTramos.fin, desde)))!);
}
