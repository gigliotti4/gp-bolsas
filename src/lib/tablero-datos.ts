import "server-only";
import { and, eq, gte, isNotNull, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { maquinas, ordenesTrabajo, otEtapas, otTramos } from "@/db/schema";
import { finDeParada, type ParadaTablero } from "./tablero";

/** Una parada larga que empezo antes del periodo se busca hasta este margen hacia atras. */
const MARGEN_PARADAS_MS = 31 * 86_400_000;

/**
 * Paradas de maquina (tramos cerrados al pausar, con motivo) que tocan el
 * lapso [desde, hasta), con su duracion: hasta que la etapa volvio a arrancar,
 * hasta ahora si sigue parada o hasta que se termino la etapa (`finDeParada`).
 * Las que cierra la cancelacion de una OT no tienen motivo y no cuentan.
 */
export async function paradasEntre(desde: Date, hasta: Date, ahora: Date): Promise<ParadaTablero[]> {
  const filas = await db
    .select({
      sector: otEtapas.sector,
      maquinaId: otTramos.maquinaId,
      motivo: otTramos.motivo,
      fin: otTramos.fin,
      siguienteInicio: sql<Date | null>`(
        select min(t2.inicio) from ot_tramos t2
        where t2.etapa_id = ${otTramos.etapaId} and t2.inicio >= ${otTramos.fin} and t2.id <> ${otTramos.id}
      )`.mapWith(otTramos.inicio),
      estadoEtapa: otEtapas.estado,
      terminadaEn: otEtapas.terminadaEn,
      estadoOt: ordenesTrabajo.estado,
      horasPorDia: maquinas.horasPorDia,
      diasPorSemana: maquinas.diasPorSemana,
    })
    .from(otTramos)
    .innerJoin(otEtapas, eq(otTramos.etapaId, otEtapas.id))
    .innerJoin(ordenesTrabajo, eq(otEtapas.ordenId, ordenesTrabajo.id))
    .leftJoin(maquinas, eq(otTramos.maquinaId, maquinas.id))
    .where(
      and(
        eq(otTramos.cierre, "parada"),
        isNotNull(otTramos.motivo),
        lt(otTramos.fin, hasta),
        gte(otTramos.fin, new Date(desde.getTime() - MARGEN_PARADAS_MS)),
      ),
    );
  return filas.flatMap((f) => {
    if (!f.fin || !f.motivo) return [];
    const fin = finDeParada({ ...f, fin: f.fin }, ahora);
    if (fin.getTime() <= desde.getTime() && f.fin.getTime() < desde.getTime()) return [];
    return [
      { sector: f.sector, maquinaId: f.maquinaId, motivo: f.motivo, desde: f.fin, hasta: fin, horasPorDia: f.horasPorDia, diasPorSemana: f.diasPorSemana },
    ];
  });
}
