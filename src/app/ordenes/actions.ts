"use server";

import { and, desc, eq, like } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { clientes, ordenesTrabajo, presupuestoItems } from "@/db/schema";
import { requerirAdmin } from "@/lib/auth";
import { esViolacionUnica } from "@/lib/db-errores";
import { calcularOt } from "@/lib/ot/calculo";
import { ordenSchema, transporteSchema } from "@/lib/ot/input";
import { prefijoMes, siguienteNumero } from "@/lib/ot/numero";
import { ESTADOS_OT, ESTADOS_OT_EDITABLES, type EstadoOt } from "@/lib/ot/opciones";

export type GuardarOrdenState = { error?: string } | undefined;

export async function guardarOrden(_prev: GuardarOrdenState, formData: FormData): Promise<GuardarOrdenState> {
  const usuario = await requerirAdmin();

  let crudo: unknown;
  try {
    crudo = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "No se pudo leer la orden. Recargá la página e intentá de nuevo." };
  }
  const r = ordenSchema.safeParse(crudo);
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Datos inválidos." };
  const p = r.data;

  const [cliente] = await db.select({ id: clientes.id, activo: clientes.activo }).from(clientes).where(eq(clientes.id, p.clienteId)).limit(1);
  if (!cliente || !cliente.activo) return { error: "El cliente elegido no existe o está inactivo." };

  // El vinculo con el presupuesto es informativo: si no cierra, se guarda sin vinculo.
  let presupuestoId = p.presupuestoId;
  let presupuestoItemId = p.presupuestoItemId;
  if (presupuestoItemId !== null) {
    const [item] = await db
      .select({ presupuestoId: presupuestoItems.presupuestoId })
      .from(presupuestoItems)
      .where(eq(presupuestoItems.id, presupuestoItemId))
      .limit(1);
    if (!item || (presupuestoId !== null && item.presupuestoId !== presupuestoId)) {
      presupuestoId = null;
      presupuestoItemId = null;
    } else {
      presupuestoId = item.presupuestoId;
    }
  }

  const calculo = calcularOt(p.datos);
  const cabecera = {
    clienteId: p.clienteId,
    oc: p.oc === "" ? null : p.oc,
    trabajo: p.trabajo,
    codigoInterno: p.codigoInterno === "" ? null : p.codigoInterno,
    fechaEntrega: p.fechaEntrega,
    calculo,
  };

  const idEditado = formData.get("ordenId");
  if (idEditado !== null) {
    const id = Number(idEditado);
    if (!Number.isInteger(id)) return { error: "Orden inválida." };
    const [actual] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id)).limit(1);
    if (!actual) return { error: "La orden no existe." };
    if (!ESTADOS_OT_EDITABLES.includes(actual.estado)) {
      return { error: "Una orden terminada o cancelada no se puede editar." };
    }
    await db
      .update(ordenesTrabajo)
      .set({
        ...cabecera,
        // La etiqueta de transporte se carga aparte: no se pierde al editar la OT.
        datos: { ...p.datos, transporte: p.datos.transporte ?? actual.datos.transporte },
        actualizadoEn: new Date(),
      })
      .where(eq(ordenesTrabajo.id, id));
    revalidatePath("/ordenes");
    revalidatePath(`/ordenes/${id}`);
    if (actual.presupuestoId !== null) revalidatePath(`/presupuestos/${actual.presupuestoId}`);
    redirect(`/ordenes/${id}`);
  }

  const prefijo = prefijoMes(new Date());
  let nuevoId: number | null = null;
  for (let intento = 0; intento < 4 && nuevoId === null; intento++) {
    try {
      nuevoId = await db.transaction(async (tx) => {
        const [ultimo] = await tx
          .select({ numero: ordenesTrabajo.numero })
          .from(ordenesTrabajo)
          .where(like(ordenesTrabajo.numero, `${prefijo}-%`))
          .orderBy(desc(ordenesTrabajo.numero))
          .limit(1);
        const [fila] = await tx
          .insert(ordenesTrabajo)
          .values({
            ...cabecera,
            numero: siguienteNumero(prefijo, ultimo?.numero ?? null),
            presupuestoId,
            presupuestoItemId,
            creadoPor: usuario.id,
            datos: p.datos,
          })
          .returning({ id: ordenesTrabajo.id });
        return fila.id;
      });
    } catch (e) {
      // Dos altas a la vez pueden pedir el mismo numero: se reintenta.
      if (!esViolacionUnica(e) || intento === 3) throw e;
    }
  }

  revalidatePath("/ordenes");
  if (presupuestoId !== null) revalidatePath(`/presupuestos/${presupuestoId}`);
  redirect(`/ordenes/${nuevoId}`);
}

export async function cambiarEstadoOrden(formData: FormData) {
  await requerirAdmin();
  const id = Number(formData.get("id"));
  const estado = String(formData.get("estado"));
  if (!Number.isInteger(id)) return;
  if (!(ESTADOS_OT as readonly string[]).includes(estado)) return;
  const [fila] = await db
    .update(ordenesTrabajo)
    .set({ estado: estado as EstadoOt, actualizadoEn: new Date() })
    .where(and(eq(ordenesTrabajo.id, id)))
    .returning({ presupuestoId: ordenesTrabajo.presupuestoId });
  revalidatePath("/ordenes");
  revalidatePath(`/ordenes/${id}`);
  if (fila?.presupuestoId) revalidatePath(`/presupuestos/${fila.presupuestoId}`);
}

export type TransporteState = { error?: string; ok?: boolean } | undefined;

/** Guarda los datos de la etiqueta de transporte dentro de la OT (datos.transporte). */
export async function guardarTransporteOrden(_prev: TransporteState, formData: FormData): Promise<TransporteState> {
  await requerirAdmin();
  const id = Number(formData.get("ordenId"));
  if (!Number.isInteger(id)) return { error: "Orden inválida." };
  const t = (k: string) => String(formData.get(k) ?? "");
  const r = transporteSchema.safeParse({
    remitente: { nombre: t("remNombre"), dni: t("remDni"), localidad: t("remLocalidad"), telefono: t("remTelefono") },
    destinatario: {
      nombre: t("destNombre"),
      dni: t("destDni"),
      direccion: t("destDireccion"),
      localidad: t("destLocalidad"),
      codigoPostal: t("destCodigoPostal"),
      telefono: t("destTelefono"),
    },
    bultos: t("bultos"),
    observaciones: t("observaciones"),
  });
  if (!r.success) return { error: r.error.issues[0]?.message ?? "Datos inválidos." };

  const [actual] = await db.select({ datos: ordenesTrabajo.datos }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id)).limit(1);
  if (!actual) return { error: "La orden no existe." };
  await db
    .update(ordenesTrabajo)
    .set({ datos: { ...actual.datos, transporte: r.data }, actualizadoEn: new Date() })
    .where(eq(ordenesTrabajo.id, id));
  revalidatePath(`/ordenes/${id}`);
  revalidatePath(`/ordenes/${id}/etiqueta`);
  return { ok: true };
}
