"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { ordenesTrabajo } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { registrarHistorial } from "@/lib/historial-datos";
import { columnaAdministracion, esEstadoAdmin, ETIQUETA_ESTADO_ADMIN } from "@/lib/tablero-ot";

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
