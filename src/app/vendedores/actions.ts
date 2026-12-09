"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { comisionesCanal, vendedores } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { CANALES_VENTA, ETIQUETA_CANAL, porcentajeAFraccion } from "@/lib/comisiones";

export type VendedorState = { error?: string; ok?: string } | undefined;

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
  await requerirPermiso("vendedores");
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (nombre.length < 2) return { error: "Ingresá el nombre." };
  if (await nombreRepetido(nombre)) return { error: "Ya existe un vendedor con ese nombre." };
  await db.insert(vendedores).values({ nombre });
  revalidatePath("/vendedores");
  revalidatePath("/usuarios");
  return { ok: `Vendedor ${nombre} creado.` };
}

export async function guardarVendedor(_prev: VendedorState, formData: FormData): Promise<VendedorState> {
  await requerirPermiso("vendedores");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { error: "Vendedor inválido." };
  const nombre = String(formData.get("nombre") ?? "").trim();
  if (nombre.length < 2) return { error: "Ingresá el nombre." };
  if (await nombreRepetido(nombre, id)) return { error: "Ya existe un vendedor con ese nombre." };
  await db.update(vendedores).set({ nombre }).where(eq(vendedores.id, id));
  revalidatePath("/vendedores");
  revalidatePath("/clientes");
  revalidatePath("/usuarios");
  return { ok: "Guardado." };
}

export async function cambiarEstadoVendedor(formData: FormData) {
  await requerirPermiso("vendedores");
  const id = Number(formData.get("id"));
  const activo = formData.get("activo") === "true";
  if (!Number.isInteger(id)) return;
  await db.update(vendedores).set({ activo }).where(eq(vendedores.id, id));
  revalidatePath("/vendedores");
  revalidatePath("/usuarios");
}

/** Guarda los porcentajes de los cuatro canales (campos `<canal>.primera` y `<canal>.siguientes`, en %). */
export async function guardarComisiones(_prev: VendedorState, formData: FormData): Promise<VendedorState> {
  await requerirPermiso("vendedores");
  const filas: { canal: (typeof CANALES_VENTA)[number]; primera: number; siguientes: number }[] = [];
  for (const canal of CANALES_VENTA) {
    const primera = porcentajeAFraccion(String(formData.get(`${canal}.primera`) ?? ""));
    const siguientes = porcentajeAFraccion(String(formData.get(`${canal}.siguientes`) ?? ""));
    if (primera === null || siguientes === null) {
      return { error: `${ETIQUETA_CANAL[canal]}: la comisión debe ser un porcentaje entre 0 y 100.` };
    }
    filas.push({ canal, primera, siguientes });
  }
  const ahora = new Date();
  for (const f of filas) {
    await db
      .insert(comisionesCanal)
      .values({ ...f, actualizadoEn: ahora })
      .onConflictDoUpdate({ target: comisionesCanal.canal, set: { primera: f.primera, siguientes: f.siguientes, actualizadoEn: ahora } });
  }
  revalidatePath("/vendedores");
  revalidatePath("/presupuestos");
  return { ok: "Comisiones guardadas." };
}
