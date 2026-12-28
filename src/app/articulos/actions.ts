"use server";

import { and, eq, not, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { articulos } from "@/db/schema";
import { codigoEnUso } from "@/lib/articulos";
import { requerirPermiso } from "@/lib/auth";

/** Los que generan codigos (OT, nota de venta) o los cargan en iPN (facturacion) avisan que ya esta alla. */
const QUIEN_CARGA = ["ordenes.editar", "presupuestos.editar", "facturacion"] as const;

function idDe(formData: FormData): number | null {
  const id = Number(formData.get("id"));
  return Number.isInteger(id) && id > 0 ? id : null;
}

/** "Ya esta en iPN": el codigo sale de la lista de pendientes. */
export async function marcarCargadoEnIpn(formData: FormData) {
  await requerirPermiso(...QUIEN_CARGA);
  const id = idDe(formData);
  if (id === null) return;
  await db
    .update(articulos)
    .set({ pendienteIpn: false, actualizadoEn: new Date() })
    .where(and(eq(articulos.id, id), eq(articulos.pendienteIpn, true)));
  revalidatePath("/articulos");
  revalidatePath("/ordenes", "layout");
}

/**
 * Quita un codigo pendiente que no usa nadie (p. ej. se cambio el codigo de la OT antes de cargarlo en iPN).
 * Si lo usa una OT, un presupuesto o una nota de venta, no se toca.
 */
export async function quitarArticuloPendiente(formData: FormData) {
  await requerirPermiso(...QUIEN_CARGA);
  const id = idDe(formData);
  if (id === null) return;
  await db
    .delete(articulos)
    .where(and(eq(articulos.id, id), eq(articulos.pendienteIpn, true), not(codigoEnUso(sql`${articulos.codigo}`))));
  revalidatePath("/articulos");
}
