"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { clientes, vendedores } from "@/db/schema";
import { getUsuarioActual } from "@/lib/auth";
import { CAMPOS, parsearCliente } from "@/lib/clientes-campos";

export type ClienteState =
  | {
      errores?: Partial<Record<string, string>>;
      valores?: Record<string, string>;
      mensaje?: string;
    }
  | undefined;

export async function guardarCliente(
  _prev: ClienteState,
  formData: FormData,
): Promise<ClienteState> {
  await getUsuarioActual(); // cualquier usuario activo puede gestionar clientes

  const crudo = Object.fromEntries(CAMPOS.map((c) => [c.k, String(formData.get(c.k) ?? "")]));
  const idTexto = String(formData.get("id") ?? "");
  const id = idTexto ? Number(idTexto) : null;

  const ids = await db.select({ id: vendedores.id }).from(vendedores);
  const r = parsearCliente(crudo, new Set(ids.map((v) => v.id)));
  if (!r.ok) return { errores: r.errores, valores: crudo };

  if (id !== null && Number.isInteger(id)) {
    await db.update(clientes).set(r.fila).where(eq(clientes.id, id));
  } else {
    await db.insert(clientes).values({ ...r.fila, razonSocial: r.fila.razonSocial! });
  }
  revalidatePath("/clientes");
  redirect("/clientes");
}

export async function cambiarEstadoCliente(formData: FormData) {
  await getUsuarioActual();
  const id = Number(formData.get("id"));
  const activo = formData.get("activo") === "true";
  if (!Number.isInteger(id)) return;
  await db.update(clientes).set({ activo }).where(eq(clientes.id, id));
  revalidatePath("/clientes");
}
