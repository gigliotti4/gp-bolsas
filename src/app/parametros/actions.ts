"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { parametrosCosto } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { obtenerDolarBna } from "@/lib/dolar";
import { parametrosVigentes } from "@/lib/parametros";
import { parametrosDesdeFormulario } from "@/lib/parametros-form";

export type ParametrosState =
  | { errores?: Record<string, string>; valores?: Record<string, string>; ok?: string; mensaje?: string }
  | undefined;

export async function guardarParametros(
  _prev: ParametrosState,
  formData: FormData,
): Promise<ParametrosState> {
  const admin = await requerirPermiso("parametros");
  const vigente = await parametrosVigentes();

  const r = parametrosDesdeFormulario((k) => {
    const v = formData.get(k);
    return typeof v === "string" ? v : null;
  }, vigente.datos);

  if (!r.ok) {
    const valores: Record<string, string> = {};
    for (const [k, v] of formData.entries()) if (typeof v === "string") valores[k] = v;
    return { errores: r.errores, valores, mensaje: "Revisá los campos marcados." };
  }

  await db.insert(parametrosCosto).values({
    dolar: r.dolarManual,
    dolarModo: r.dolarModo,
    datos: r.datos,
    motivo: r.motivo,
    creadoPor: admin.id,
  });
  revalidatePath("/parametros");
  return { ok: "Parámetros guardados. Los presupuestos nuevos usan estos valores." };
}

export async function actualizarDolarAhora() {
  await requerirPermiso("parametros");
  await obtenerDolarBna(true);
  revalidatePath("/parametros");
}
