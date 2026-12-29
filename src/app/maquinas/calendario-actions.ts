"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { calendarioPlanta, controlAjustes, maquinas, metasExtrusion } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { cierreSchema, medicionSchema, metaSchema } from "@/lib/calendario";
import { numeroDeTexto } from "@/lib/facturacion";
import { fechaCorta } from "@/lib/ot/formato";

/** `alta`: id del ultimo cierre agregado; el formulario se vacia cuando cambia, no con un error. */
export type CalendarioState = { error?: string; ok?: string; alta?: number } | undefined;

const texto = (f: FormData, campo: string) => String(f.get(campo) ?? "");

function revalidar() {
  revalidatePath("/maquinas");
  revalidatePath("/control");
}

export async function agregarCierre(prev: CalendarioState, formData: FormData): Promise<CalendarioState> {
  const u = await requerirPermiso("produccion.control");
  const maquina = texto(formData, "maquinaId");
  const r = cierreSchema.safeParse({
    desde: texto(formData, "desde"),
    hasta: texto(formData, "hasta"),
    maquinaId: maquina === "" ? null : Number(maquina),
    motivo: texto(formData, "motivo"),
    detalle: texto(formData, "detalle"),
  });
  if (!r.success) return { error: r.error.issues[0].message, alta: prev?.alta };
  if (r.data.maquinaId !== null) {
    const [m] = await db.select({ id: maquinas.id }).from(maquinas).where(eq(maquinas.id, r.data.maquinaId)).limit(1);
    if (!m) return { error: "La máquina no existe.", alta: prev?.alta };
  }
  const [c] = await db
    .insert(calendarioPlanta)
    .values({ ...r.data, creadoPor: u.id })
    .returning({ id: calendarioPlanta.id });
  revalidar();
  return { ok: `Agregado al calendario: ${fechaCorta(r.data.desde)}${r.data.hasta !== r.data.desde ? ` al ${fechaCorta(r.data.hasta)}` : ""}.`, alta: c.id };
}

export async function quitarCierre(formData: FormData): Promise<void> {
  await requerirPermiso("produccion.control");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await db.delete(calendarioPlanta).where(eq(calendarioPlanta.id, id));
  revalidar();
}

/** La meta nueva vale desde el mes elegido: los meses anteriores conservan la suya. */
export async function guardarMeta(_prev: CalendarioState, formData: FormData): Promise<CalendarioState> {
  const u = await requerirPermiso("produccion.control");
  const r = metaSchema.safeParse({ mes: texto(formData, "mes"), kg: numeroDeTexto(texto(formData, "kg")) });
  if (!r.success) return { error: r.error.issues[0].message };
  const valores = { kg: r.data.kg, actualizadoPor: u.id, actualizadoEn: new Date() };
  await db
    .insert(metasExtrusion)
    .values({ mes: r.data.mes, ...valores })
    .onConflictDoUpdate({ target: metasExtrusion.mes, set: valores });
  revalidar();
  return { ok: "Meta guardada." };
}

export async function guardarMedicion(_prev: CalendarioState, formData: FormData): Promise<CalendarioState> {
  const u = await requerirPermiso("produccion.control");
  const r = medicionSchema.safeParse(texto(formData, "medicionDesde"));
  if (!r.success) return { error: "La fecha no es válida." };
  const valores = { medicionDesde: r.data, actualizadoPor: u.id, actualizadoEn: new Date() };
  await db
    .insert(controlAjustes)
    .values({ id: 1, ...valores })
    .onConflictDoUpdate({ target: controlAjustes.id, set: valores });
  revalidar();
  return { ok: r.data ? `Se mide desde el ${fechaCorta(r.data)}.` : "Se mide todo lo cargado." };
}
