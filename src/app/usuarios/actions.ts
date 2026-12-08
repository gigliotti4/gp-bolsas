"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { ROLES, usuarios } from "@/db/schema";
import { requerirAdmin } from "@/lib/auth";

export type UsuarioState = { error?: string; ok?: string } | undefined;

const password = z.string().min(10, "La contraseña debe tener al menos 10 caracteres.");

const esquemaNuevo = z.object({
  nombre: z.string().trim().min(2, "Ingresá el nombre."),
  email: z.string().trim().toLowerCase().email("El email no es válido."),
  rol: z.enum(ROLES),
  password,
});

export async function crearUsuario(_prev: UsuarioState, formData: FormData): Promise<UsuarioState> {
  await requerirAdmin();
  const r = esquemaNuevo.safeParse({
    nombre: formData.get("nombre"),
    email: formData.get("email"),
    rol: formData.get("rol"),
    password: formData.get("password"),
  });
  if (!r.success) return { error: r.error.issues[0].message };

  const existe = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, r.data.email));
  if (existe.length > 0) return { error: "Ya existe un usuario con ese email." };

  await db.insert(usuarios).values({
    nombre: r.data.nombre,
    email: r.data.email,
    rol: r.data.rol,
    passwordHash: await bcrypt.hash(r.data.password, 12),
  });
  revalidatePath("/usuarios");
  return { ok: `Usuario ${r.data.nombre} creado.` };
}

export async function cambiarEstadoUsuario(formData: FormData) {
  const yo = await requerirAdmin();
  const id = Number(formData.get("id"));
  const activo = formData.get("activo") === "true";
  if (!Number.isInteger(id) || id === yo.id) return; // no se puede desactivar a uno mismo
  await db.update(usuarios).set({ activo }).where(eq(usuarios.id, id));
  revalidatePath("/usuarios");
}

export async function restablecerPassword(
  _prev: UsuarioState,
  formData: FormData,
): Promise<UsuarioState> {
  await requerirAdmin();
  const id = Number(formData.get("id"));
  const r = password.safeParse(formData.get("password"));
  if (!Number.isInteger(id)) return { error: "Usuario inválido." };
  if (!r.success) return { error: r.error.issues[0].message };
  await db
    .update(usuarios)
    .set({ passwordHash: await bcrypt.hash(r.data, 12) })
    .where(eq(usuarios.id, id));
  return { ok: "Contraseña actualizada." };
}
