"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { vendedores } from "@/db/schema";
import { requerirAdmin } from "@/lib/auth";
import { parsearNumero } from "@/lib/clientes-campos";

export type VendedorState = { error?: string; ok?: string } | undefined;

function leerComision(texto: string): number | string {
  const n = parsearNumero(texto) ?? 0;
  if (Number.isNaN(n) || n < 0 || n > 100) return "La comisión debe ser un porcentaje entre 0 y 100.";
  return n / 100;
}

async function nombreRepetido(nombre: string, excepto?: number) {
  const r = await db
    .select({ id: vendedores.id })
    .from(vendedores)
    .where(
      and(
        sql`lower(${vendedores.nombre}) = lower(${nombre})`,
        excepto ? ne(vendedores.id, excepto) : undefined,
      ),
    );
  return r.length > 0;
}

export async function crearVendedor(_prev: VendedorState, formData: FormData): Promise<VendedorState> {
  await requerirAdmin();
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (nombre.length < 2) return { error: "Ingresá el nombre." };
  const comision = leerComision(String(formData.get("comision") ?? ""));
  if (typeof comision === "string") return { error: comision };
  if (await nombreRepetido(nombre)) return { error: "Ya existe un vendedor con ese nombre." };
  await db.insert(vendedores).values({ nombre, comision });
  revalidatePath("/vendedores");
  return { ok: `Vendedor ${nombre} creado.` };
}

export async function guardarVendedor(_prev: VendedorState, formData: FormData): Promise<VendedorState> {
  await requerirAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { error: "Vendedor inválido." };
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (nombre.length < 2) return { error: "Ingresá el nombre." };
  const comision = leerComision(String(formData.get("comision") ?? ""));
  if (typeof comision === "string") return { error: comision };
  if (await nombreRepetido(nombre, id)) return { error: "Ya existe un vendedor con ese nombre." };
  await db.update(vendedores).set({ nombre, comision }).where(eq(vendedores.id, id));
  revalidatePath("/vendedores");
  revalidatePath("/clientes");
  return { ok: "Guardado." };
}

export async function cambiarEstadoVendedor(formData: FormData) {
  await requerirAdmin();
  const id = Number(formData.get("id"));
  const activo = formData.get("activo") === "true";
  if (!Number.isInteger(id)) return;
  await db.update(vendedores).set({ activo }).where(eq(vendedores.id, id));
  revalidatePath("/vendedores");
}
