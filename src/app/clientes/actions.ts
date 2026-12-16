"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { clientes, vendedores } from "@/db/schema";
import { requerirPermiso, tienePermiso, type UsuarioSesion } from "@/lib/auth";
import { CAMPOS, parsearCliente } from "@/lib/clientes-campos";
import { clienteAlAlcance } from "@/lib/permisos";
import { formatearCuit } from "@/lib/cuit";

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
  const usuario = await requerirPermiso("clientes.editar");

  const crudo = Object.fromEntries(CAMPOS.map((c) => [c.k, String(formData.get(c.k) ?? "")]));
  const idTexto = String(formData.get("id") ?? "");
  const id = idTexto ? Number(idTexto) : null;

  const ids = await db.select({ id: vendedores.id }).from(vendedores);
  const r = parsearCliente(crudo, new Set(ids.map((v) => v.id)));
  if (!r.ok) return { errores: r.errores, valores: crudo };

  // Sin "clientes.vendedor" no se toca el vendedor asignado: al editar queda el que
  // estaba (undefined = Drizzle no lo actualiza) y el cliente nuevo va al vendedor del usuario.
  const cambiaVendedor = tienePermiso(usuario, "clientes.vendedor");
  if (id !== null && Number.isInteger(id)) {
    if (!(await puedeTocar(usuario, id))) return { errores: {}, valores: crudo, mensaje: "Ese cliente no es tuyo." };
    await db
      .update(clientes)
      .set(cambiaVendedor ? r.fila : { ...r.fila, vendedorId: undefined })
      .where(eq(clientes.id, id));
  } else {
    await db.insert(clientes).values({
      ...r.fila,
      razonSocial: r.fila.razonSocial!,
      ...(cambiaVendedor ? {} : { vendedorId: usuario.vendedorId }),
    });
  }
  revalidatePath("/clientes");
  redirect("/clientes");
}

export async function cambiarEstadoCliente(formData: FormData) {
  const usuario = await requerirPermiso("clientes.editar");
  const id = Number(formData.get("id"));
  const activo = formData.get("activo") === "true";
  if (!Number.isInteger(id)) return;
  if (!(await puedeTocar(usuario, id))) return;
  await db.update(clientes).set({ activo }).where(eq(clientes.id, id));
  revalidatePath("/clientes");
}

/** Sin "clientes.todos" solo se editan los clientes asignados al vendedor vinculado. */
async function puedeTocar(usuario: UsuarioSesion, clienteId: number): Promise<boolean> {
  if (tienePermiso(usuario, "clientes.todos")) return true;
  const [c] = await db.select({ vendedorId: clientes.vendedorId }).from(clientes).where(eq(clientes.id, clienteId)).limit(1);
  return c !== undefined && clienteAlAlcance(usuario, c.vendedorId);
}

/** Campos del alta rapida desde el cotizador; el resto se completa despues en Clientes. */
const CAMPOS_ALTA_RAPIDA = ["razonSocial", "cuit", "condicionIva", "telefono", "email", "contacto", "canal"] as const;

export type ClienteCreado = {
  id: number;
  razonSocial: string;
  cuit: string | null;
  codigo: string | null;
  nombreFantasia: string | null;
  condicionIva: string | null;
};

export type AltaRapidaState =
  | { errores?: Partial<Record<string, string>>; mensaje?: string; creado?: ClienteCreado }
  | undefined;

/**
 * Alta de un cliente desde el editor de presupuesto (modal), sin salir de la
 * pantalla. Queda asignado al vendedor vinculado del usuario, asi tambien lo ve
 * quien no tiene "clientes.todos".
 */
export async function crearClienteRapido(_prev: AltaRapidaState, formData: FormData): Promise<AltaRapidaState> {
  const usuario = await requerirPermiso("clientes.editar");

  const crudo: Record<string, string> = {};
  for (const k of CAMPOS_ALTA_RAPIDA) crudo[k] = String(formData.get(k) ?? "");
  const r = parsearCliente(crudo, new Set());
  if (!r.ok) return { errores: r.errores };

  if (r.fila.cuit) {
    const [existe] = await db.select({ id: clientes.id }).from(clientes).where(eq(clientes.cuit, r.fila.cuit)).limit(1);
    if (existe) return { errores: { cuit: "Ya hay un cliente con ese CUIT: buscalo en la lista." } };
  }

  const [nuevo] = await db
    .insert(clientes)
    .values({ ...r.fila, razonSocial: r.fila.razonSocial!, vendedorId: usuario.vendedorId })
    .returning({
      id: clientes.id,
      razonSocial: clientes.razonSocial,
      cuit: clientes.cuit,
      codigo: clientes.codigo,
      nombreFantasia: clientes.nombreFantasia,
      condicionIva: clientes.condicionIva,
    });
  revalidatePath("/clientes");
  return { creado: { ...nuevo, cuit: nuevo.cuit ? formatearCuit(nuevo.cuit) : null } };
}
