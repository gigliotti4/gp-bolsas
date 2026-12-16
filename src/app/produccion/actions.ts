"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { ordenesTrabajo, otEtapas } from "@/db/schema";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import {
  ACCIONES_ETAPA,
  accionesDisponibles,
  anexarObservacion,
  aplicarAccion,
  cierreSchemaParaSector,
  estadoOtDerivado,
  estaHabilitada,
  type AccionEtapa,
  type Cierre,
} from "@/lib/ot/etapas";
import { ETIQUETA_ESTADO_OT, ETIQUETA_SECTOR, ETIQUETA_UNIDAD } from "@/lib/ot/opciones";
import { registrarHistorial } from "@/lib/historial-datos";

const VERBO_ACCION: Record<AccionEtapa, string> = {
  iniciar: "inició",
  pausar: "pausó",
  reanudar: "reanudó",
  terminar: "terminó",
  reabrir: "reabrió",
};

const numeroAr = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

export type EtapaState = { error?: string; ok?: string } | undefined;

const numero = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "").trim().replace(",", ".");
  return s === "" ? undefined : Number(s);
};

function revalidarTarea(etapaId: number, ordenId: number) {
  revalidatePath("/produccion");
  revalidatePath(`/produccion/${etapaId}`);
  revalidatePath("/ordenes");
  revalidatePath(`/ordenes/${ordenId}`);
}

/**
 * Iniciar / pausar / reanudar / terminar / reabrir una etapa. El operario
 * solo toca las de su sector y solo si estan habilitadas; el admin puede
 * forzar. Al terminar la ultima etapa la OT pasa a terminada.
 */
export async function accionEtapa(_prev: EtapaState, formData: FormData): Promise<EtapaState> {
  const u = await requerirPermiso("produccion.tablet");
  const esAdmin = tienePermiso(u, "ordenes.editar"); // supervisa la produccion
  const etapaId = Number(formData.get("etapaId"));
  const accion = String(formData.get("accion")) as AccionEtapa;
  if (!Number.isInteger(etapaId)) return { error: "Tarea inválida." };
  if (!(ACCIONES_ETAPA as readonly string[]).includes(accion)) return { error: "Acción inválida." };

  const [etapa] = await db.select().from(otEtapas).where(eq(otEtapas.id, etapaId)).limit(1);
  if (!etapa) return { error: "La tarea no existe." };
  if (!esAdmin && etapa.sector !== u.sector) return { error: "Esta tarea es de otro sector." };

  const [ot] = await db.select({ estado: ordenesTrabajo.estado }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, etapa.ordenId)).limit(1);
  if (!ot) return { error: "La orden no existe." };
  if (ot.estado !== "en_produccion" && !(esAdmin && accion === "reabrir")) {
    return { error: "La orden no está en producción." };
  }

  const todas = await db.select().from(otEtapas).where(eq(otEtapas.ordenId, etapa.ordenId));
  const habilitada = estaHabilitada(etapa, todas);
  if (!accionesDisponibles(etapa, { habilitada, esAdmin }).includes(accion)) {
    return { error: habilitada ? "Esa acción no corresponde al estado de la tarea." : "Todavía no terminó la etapa anterior." };
  }

  let cierre: Cierre | undefined;
  if (accion === "terminar") {
    const r = cierreSchemaParaSector(etapa.sector).safeParse({
      producido: numero(formData.get("producido")),
      unidad: String(formData.get("unidad") ?? ""),
      merma: numero(formData.get("merma")) ?? 0,
      observaciones: String(formData.get("observaciones") ?? ""),
    });
    if (!r.success) return { error: r.error.issues[0].message };
    cierre = r.data;
  }

  const ahora = new Date();
  const r = aplicarAccion(etapa, accion, ahora, cierre);
  if (!r.ok) return { error: r.error };

  const ok = await db.transaction(async (tx) => {
    // Si otra tablet cambio la tarea mientras tanto, no se pisa.
    const filas = await tx
      .update(otEtapas)
      .set({ ...r.cambios, actualizadoEn: ahora })
      .where(and(eq(otEtapas.id, etapaId), eq(otEtapas.estado, etapa.estado)))
      .returning({ id: otEtapas.id });
    if (filas.length === 0) return false;

    const actualizadas = todas.map((e) => (e.id === etapaId ? { ...e, ...r.cambios } : e));
    const derivado = estadoOtDerivado(actualizadas);
    if (derivado !== ot.estado) {
      await tx.update(ordenesTrabajo).set({ estado: derivado, actualizadoEn: ahora }).where(eq(ordenesTrabajo.id, etapa.ordenId));
    }
    let resumen = `${ETIQUETA_SECTOR[etapa.sector]}: ${VERBO_ACCION[accion]} la etapa`;
    if (cierre) {
      resumen += ` (producido ${numeroAr.format(cierre.producido)} ${ETIQUETA_UNIDAD[cierre.unidad]}, merma ${numeroAr.format(cierre.merma)})`;
    }
    if (derivado !== ot.estado) resumen += `; la OT pasó a ${ETIQUETA_ESTADO_OT[derivado]}`;
    await registrarHistorial(tx, { entidad: "ot", entidadId: etapa.ordenId, accion: "etapa", usuarioId: u.id, resumen, creadoEn: ahora });
    return true;
  });
  if (!ok) return { error: "Otra tablet modificó esta tarea. Recargá la pantalla." };

  revalidarTarea(etapaId, etapa.ordenId);
  const mensajes: Record<AccionEtapa, string> = {
    iniciar: "Tarea iniciada.",
    pausar: "Tarea pausada.",
    reanudar: "Tarea reanudada.",
    terminar: "Tarea terminada.",
    reabrir: "Tarea reabierta.",
  };
  return { ok: mensajes[accion] };
}

const notaProblema = z.string().trim().min(1, "Contá qué pasó.").max(500, "Máximo 500 caracteres.");

async function etapaDelUsuario(etapaId: number) {
  const u = await requerirPermiso("produccion.tablet");
  if (!Number.isInteger(etapaId)) return { error: "Tarea inválida." as const };
  const [etapa] = await db.select().from(otEtapas).where(eq(otEtapas.id, etapaId)).limit(1);
  if (!etapa) return { error: "La tarea no existe." as const };
  if (!tienePermiso(u, "ordenes.editar") && etapa.sector !== u.sector) return { error: "Esta tarea es de otro sector." as const };
  return { etapa, u };
}

/** "Hay un problema": marca la tarea y anexa la nota. La ve el encargado en /ordenes. */
export async function marcarProblema(_prev: EtapaState, formData: FormData): Promise<EtapaState> {
  const r = await etapaDelUsuario(Number(formData.get("etapaId")));
  if ("error" in r) return { error: r.error };
  const nota = notaProblema.safeParse(formData.get("nota"));
  if (!nota.success) return { error: nota.error.issues[0].message };
  const ahora = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(otEtapas)
      .set({
        problema: true,
        problemaNota: nota.data,
        observaciones: anexarObservacion(r.etapa.observaciones, `PROBLEMA: ${nota.data}`, ahora),
        actualizadoEn: ahora,
      })
      .where(eq(otEtapas.id, r.etapa.id));
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: r.etapa.ordenId,
      accion: "etapa",
      usuarioId: r.u.id,
      resumen: `${ETIQUETA_SECTOR[r.etapa.sector]}: avisó un problema: ${nota.data}`,
      creadoEn: ahora,
    });
  });
  revalidarTarea(r.etapa.id, r.etapa.ordenId);
  return { ok: "Se avisó al encargado." };
}

/** Observacion suelta del operario, con hora. */
export async function agregarObservacionEtapa(_prev: EtapaState, formData: FormData): Promise<EtapaState> {
  const r = await etapaDelUsuario(Number(formData.get("etapaId")));
  if ("error" in r) return { error: r.error };
  const nota = notaProblema.safeParse(formData.get("nota"));
  if (!nota.success) return { error: nota.error.issues[0].message };
  const ahora = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(otEtapas)
      .set({ observaciones: anexarObservacion(r.etapa.observaciones, nota.data, ahora), actualizadoEn: ahora })
      .where(eq(otEtapas.id, r.etapa.id));
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: r.etapa.ordenId,
      accion: "etapa",
      usuarioId: r.u.id,
      resumen: `${ETIQUETA_SECTOR[r.etapa.sector]}: observación: ${nota.data}`,
      creadoEn: ahora,
    });
  });
  revalidarTarea(r.etapa.id, r.etapa.ordenId);
  return { ok: "Observación guardada." };
}

/** El admin da por resuelto el problema; la nota queda en las observaciones. */
export async function resolverProblema(formData: FormData) {
  const usuario = await requerirPermiso("ordenes.editar");
  const etapaId = Number(formData.get("etapaId"));
  if (!Number.isInteger(etapaId)) return;
  const fila = await db.transaction(async (tx) => {
    const [f] = await tx
      .update(otEtapas)
      .set({ problema: false, actualizadoEn: new Date() })
      .where(and(eq(otEtapas.id, etapaId), eq(otEtapas.problema, true)))
      .returning({ ordenId: otEtapas.ordenId, sector: otEtapas.sector });
    if (f) {
      await registrarHistorial(tx, {
        entidad: "ot",
        entidadId: f.ordenId,
        accion: "etapa",
        usuarioId: usuario.id,
        resumen: `${ETIQUETA_SECTOR[f.sector]}: dio por resuelto el problema`,
      });
    }
    return f;
  });
  if (fila) revalidarTarea(etapaId, fila.ordenId);
}
