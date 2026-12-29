"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { ordenesTrabajo, otEtapas, otNotas, usuarios } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { registrarHistorial } from "@/lib/historial-datos";
import { avisarNotaOt } from "@/lib/push-avisos";
import { accedeANotas, limpiarNota, MAX_TEXTO_NOTA, puedeBorrarNota } from "@/lib/ot/notas";

export type NotaState = { error?: string } | undefined;

async function sectoresDe(ordenId: number) {
  const filas = await db.select({ sector: otEtapas.sector }).from(otEtapas).where(eq(otEtapas.ordenId, ordenId));
  return filas.map((f) => f.sector);
}

function revalidar(ordenId: number) {
  revalidatePath(`/ordenes/${ordenId}`);
  revalidatePath("/produccion", "layout");
}

/** Agrega una nota a la OT, en cualquier estado: la escribe quien la puede abrir. */
export async function agregarNotaOt(ordenId: number, texto: string): Promise<NotaState> {
  const usuario = await requerirPermiso("ordenes.ver", "produccion.tablet");
  if (!Number.isInteger(ordenId)) return { error: "Orden inválida." };
  const limpio = limpiarNota(texto);
  if (limpio === null) return { error: `Escribí una nota de hasta ${MAX_TEXTO_NOTA} caracteres.` };
  const [o] = await db.select({ id: ordenesTrabajo.id }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, ordenId)).limit(1);
  if (!o || !accedeANotas(usuario, await sectoresDe(ordenId))) return { error: "La orden no existe o no es de tu sector." };

  const notaId = await db.transaction(async (tx) => {
    const [nota] = await tx.insert(otNotas).values({ ordenId, autorId: usuario.id, texto: limpio }).returning({ id: otNotas.id });
    await registrarHistorial(tx, { entidad: "ot", entidadId: ordenId, accion: "nota", usuarioId: usuario.id, resumen: `Agregó una nota: ${limpio}` });
    return nota.id;
  });
  avisarNotaOt(notaId);
  revalidar(ordenId);
}

/** Borra una nota (su autor o quien edita las OT). El texto queda en el historial. */
export async function borrarNotaOt(formData: FormData) {
  const usuario = await requerirPermiso("ordenes.ver", "produccion.tablet");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [nota] = await db
    .select({ ordenId: otNotas.ordenId, autorId: otNotas.autorId, autor: usuarios.nombre })
    .from(otNotas)
    .innerJoin(usuarios, eq(otNotas.autorId, usuarios.id))
    .where(eq(otNotas.id, id))
    .limit(1);
  if (!nota || !puedeBorrarNota(usuario, nota.autorId) || !accedeANotas(usuario, await sectoresDe(nota.ordenId))) return;

  await db.transaction(async (tx) => {
    const [borrada] = await tx.delete(otNotas).where(eq(otNotas.id, id)).returning({ texto: otNotas.texto });
    if (!borrada) return;
    const deQuien = nota.autorId === usuario.id ? "su nota" : `la nota de ${nota.autor}`;
    await registrarHistorial(tx, { entidad: "ot", entidadId: nota.ordenId, accion: "nota", usuarioId: usuario.id, resumen: `Borró ${deQuien}: ${borrada.texto}` });
  });
  revalidar(nota.ordenId);
}
