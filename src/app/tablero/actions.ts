"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { ordenesTrabajo, otEtapas } from "@/db/schema";
import { SECTORES, type Sector } from "@/lib/ot/opciones";
import { requerirPermiso } from "@/lib/auth";
import { registrarHistorial } from "@/lib/historial-datos";
import {
  columnaAdministracion,
  columnaElegible,
  esEstadoAdmin,
  ETIQUETA_ESTADO_ADMIN,
  ETIQUETA_TABLERO,
  sectorActual,
  tituloColumna,
} from "@/lib/tablero-ot";

export type MoverState = { error?: string } | undefined;

/**
 * Mueve una OT terminada a otra columna del tablero de Administracion
 * (facturado, transporte, finalizado...). Solo se compara contra el estado que
 * vio quien la movio, asi dos personas no se pisan sin enterarse.
 */
export async function moverOtAdmin(ordenId: number, destino: string, previo: string): Promise<MoverState> {
  const usuario = await requerirPermiso("ordenes.editar", "facturacion");
  if (!Number.isInteger(ordenId)) return { error: "Orden inválida." };
  if (!esEstadoAdmin(destino) || !esEstadoAdmin(previo)) return { error: "Columna inválida." };
  if (destino === previo) return undefined;

  const ok = await db.transaction(async (tx) => {
    const filas = await tx
      .update(ordenesTrabajo)
      .set({ estadoAdmin: destino, actualizadoEn: new Date() })
      .where(
        and(
          eq(ordenesTrabajo.id, ordenId),
          eq(ordenesTrabajo.estado, "terminada"),
          // null cuenta como "terminado", igual que en el tablero.
          sql`coalesce(${ordenesTrabajo.estadoAdmin}, 'terminado') = ${previo}`,
        ),
      )
      .returning({ id: ordenesTrabajo.id });
    if (filas.length === 0) return false;
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: ordenId,
      accion: "estado",
      usuarioId: usuario.id,
      resumen: `Administración: pasó a «${ETIQUETA_ESTADO_ADMIN[destino]}»`,
      cambios: [
        {
          campo: "Administración",
          antes: ETIQUETA_ESTADO_ADMIN[columnaAdministracion(previo)],
          despues: ETIQUETA_ESTADO_ADMIN[destino],
        },
      ],
    });
    return true;
  });
  if (!ok) return { error: "Esa OT ya se movió o dejó de estar terminada. Recargá el tablero." };
  revalidatePath("/tablero");
  revalidatePath(`/ordenes/${ordenId}`);
  return undefined;
}

/**
 * Mueve una OT en produccion a otra columna del tablero de su sector, como en
 * Asana. Se guarda la columna elegida para ese sector; soltarla en la
 * automatica borra la eleccion. Solo vale si la OT sigue en ese sector y nadie
 * la movio mientras tanto (`previoManual` es la eleccion que vio quien movio).
 */
export async function moverOtTablero(
  ordenId: number,
  tablero: string,
  destino: string,
  previoVisible: string,
  previoManual: string | null,
  automatica: string,
): Promise<MoverState> {
  const usuario = await requerirPermiso("ordenes.editar", "produccion.control");
  if (!Number.isInteger(ordenId)) return { error: "Orden inválida." };
  if (!(SECTORES as readonly string[]).includes(tablero)) return { error: "Tablero inválido." };
  const sector = tablero as Sector;
  if (!columnaElegible(sector, destino)) {
    return { error: "Esa columna sale del estado de la OT: «Pendiente revisión» se deja al pasarla a producción y «En pausa», al pausar en la tablet." };
  }
  if (previoManual !== null && !columnaElegible(sector, previoManual)) return { error: "Columna inválida." };
  if (destino === previoVisible) return undefined;
  const nueva = destino === automatica ? null : destino;

  const r = await db.transaction(async (tx) => {
    const etapas = await tx
      .select({ sector: otEtapas.sector, estado: otEtapas.estado, orden: otEtapas.orden })
      .from(otEtapas)
      .where(eq(otEtapas.ordenId, ordenId));
    if (sectorActual(etapas) !== sector) return "sector" as const;
    const clave = sql.raw(`'${sector}'`);
    const filas = await tx
      .update(ordenesTrabajo)
      .set({
        columnasTablero:
          nueva === null
            ? sql`coalesce(${ordenesTrabajo.columnasTablero}, '{}'::jsonb) - ${clave}`
            : sql`coalesce(${ordenesTrabajo.columnasTablero}, '{}'::jsonb) || jsonb_build_object(${clave}::text, ${nueva}::text)`,
        actualizadoEn: new Date(),
      })
      .where(
        and(
          eq(ordenesTrabajo.id, ordenId),
          eq(ordenesTrabajo.estado, "en_produccion"),
          sql`(${ordenesTrabajo.columnasTablero}->>${clave}) is not distinct from ${previoManual}::text`,
        ),
      )
      .returning({ id: ordenesTrabajo.id });
    if (filas.length === 0) return "cambio" as const;
    const campo = `Tablero de ${ETIQUETA_TABLERO[sector]}`;
    const despues = tituloColumna(sector, destino);
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: ordenId,
      accion: "estado",
      usuarioId: usuario.id,
      resumen: `${campo}: pasó a «${despues}»${nueva === null ? " (la que sale de la OT)" : ""}`,
      cambios: [{ campo, antes: tituloColumna(sector, previoVisible), despues }],
    });
    return "ok" as const;
  });
  if (r === "sector") return { error: "Esa OT ya no está en este tablero. Recargá la página." };
  if (r === "cambio") return { error: "Alguien movió esa OT recién. Recargá el tablero." };
  revalidatePath("/tablero");
  revalidatePath(`/ordenes/${ordenId}`);
  return undefined;
}
