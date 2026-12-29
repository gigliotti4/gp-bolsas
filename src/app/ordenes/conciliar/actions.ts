"use server";

import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { ordenesTrabajo, otEtapas, otTramos } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { registrarHistorial } from "@/lib/historial-datos";
import { conciliarSchema, motivoNoConciliar, resumenConciliacion } from "@/lib/ot/conciliar";
import { aplicarAccion } from "@/lib/ot/etapas";
import { ETIQUETA_SECTOR } from "@/lib/ot/opciones";

export type ConciliarState = { error?: string } | undefined;

/** Lo que decidio la persona sobre una OT vencida: sigue, ya se hizo o se cancela. Todo queda en el historial. */
export async function conciliarOrden(_prev: ConciliarState, formData: FormData): Promise<ConciliarState> {
  const usuario = await requerirPermiso("ordenes.editar");
  const r = conciliarSchema.safeParse({
    id: Number(formData.get("id")),
    decision: String(formData.get("decision") ?? ""),
    fechaEntrega: String(formData.get("fechaEntrega") ?? ""),
    estadoAdmin: formData.get("estadoAdmin") || null,
    nota: String(formData.get("nota") ?? ""),
  });
  if (!r.success) return { error: r.error.issues[0].message };
  const c = r.data;
  const ahora = new Date();

  const res = await db.transaction(async (tx): Promise<{ error?: string; presupuestoId?: number | null }> => {
    // Primero las etapas, como la tablet: si alguien arranca justo ahora, uno de los dos espera.
    const etapas = await tx.select().from(otEtapas).where(eq(otEtapas.ordenId, c.id)).orderBy(otEtapas.orden).for("update");
    const [o] = await tx.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, c.id)).for("update");
    if (!o) return { error: "La OT no existe." };
    if (o.estado !== "pendiente" && o.estado !== "en_produccion") return { error: "La OT ya no está abierta. Recargá la página." };
    const abiertos = etapas.length
      ? await tx.select({ etapaId: otTramos.etapaId }).from(otTramos).where(and(inArray(otTramos.etapaId, etapas.map((e) => e.id)), isNull(otTramos.fin)))
      : [];
    const motivo = motivoNoConciliar(c.decision, etapas.map((e) => ({ estado: e.estado, tramoAbierto: abiertos.some((t) => t.etapaId === e.id) })));
    if (motivo) return { error: motivo };

    const sinTerminar = c.decision === "terminada" ? etapas.filter((e) => e.estado !== "terminada").map((e) => ETIQUETA_SECTOR[e.sector]) : [];
    const nuevaFecha = c.decision === "vigente" && c.fechaEntrega && c.fechaEntrega !== o.fechaEntrega ? c.fechaEntrega : null;
    if (c.decision === "terminada") {
      await tx
        .update(otEtapas)
        .set({ estado: "terminada", iniciadaEn: sql`coalesce(${otEtapas.iniciadaEn}, now())`, ultimoInicioEn: null, terminadaEn: ahora, actualizadoEn: ahora })
        .where(and(eq(otEtapas.ordenId, c.id), ne(otEtapas.estado, "terminada")));
      await tx
        .update(ordenesTrabajo)
        .set({ estado: "terminada", estadoAdmin: c.estadoAdmin === "terminado" ? null : c.estadoAdmin, actualizadoEn: ahora })
        .where(eq(ordenesTrabajo.id, c.id));
    } else if (c.decision === "cancelada") {
      // Una en curso sin tramo (la hace un tercero) queda en pausa, como al cancelar desde la OT.
      for (const e of etapas.filter((x) => x.estado === "en_curso")) {
        const p = aplicarAccion(e, "pausar", ahora);
        if (p.ok) await tx.update(otEtapas).set({ ...p.cambios, actualizadoEn: ahora }).where(eq(otEtapas.id, e.id));
      }
      await tx.update(ordenesTrabajo).set({ estado: "cancelada", actualizadoEn: ahora }).where(eq(ordenesTrabajo.id, c.id));
    } else if (nuevaFecha) {
      await tx.update(ordenesTrabajo).set({ fechaEntrega: nuevaFecha, actualizadoEn: ahora }).where(eq(ordenesTrabajo.id, c.id));
    }
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: c.id,
      accion: "conciliacion",
      usuarioId: usuario.id,
      resumen: resumenConciliacion(c, o.fechaEntrega, sinTerminar),
      creadoEn: ahora,
    });
    return { presupuestoId: o.presupuestoId };
  });
  if (res.error) return { error: res.error };
  for (const ruta of ["/ordenes", "/ordenes/conciliar", `/ordenes/${c.id}`, "/produccion", "/tablero", "/"]) revalidatePath(ruta);
  if (res.presupuestoId) revalidatePath(`/presupuestos/${res.presupuestoId}`);
  return undefined;
}
