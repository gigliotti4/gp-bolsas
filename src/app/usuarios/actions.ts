"use server";

import bcrypt from "bcryptjs";
import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { ROLES, usuarios, vendedores } from "@/db/schema";
import { requerirAdmin } from "@/lib/auth";
import { esViolacionUnica } from "@/lib/db-errores";
import { SECTORES } from "@/lib/ot/opciones";
import { PERMISOS, esPermiso, permisosAGuardar } from "@/lib/permisos";

export type UsuarioState = { error?: string; ok?: string } | undefined;

const password = z.string().min(10, "La contraseña debe tener al menos 10 caracteres.");

/** Datos comunes al alta y a la edicion. El sector es del operario y el vendedor, del rol vendedor. */
const esquemaDatos = z
  .object({
    nombre: z.string().trim().min(2, "Ingresá el nombre."),
    email: z.string().trim().toLowerCase().email("El email no es válido."),
    rol: z.enum(ROLES),
    sector: z.enum(SECTORES).nullable(),
    vendedorId: z.preprocess((v) => (v ? Number(v) : null), z.number().int().positive().nullable()),
    permisos: z.array(z.enum(PERMISOS)),
  })
  .superRefine((u, ctx) => {
    if (u.rol === "operario" && u.sector === null) {
      ctx.addIssue({ code: "custom", path: ["sector"], message: "Elegí el sector de la tablet." });
    }
  });

type Datos = z.infer<typeof esquemaDatos>;

function leerDatos(formData: FormData) {
  return esquemaDatos.safeParse({
    nombre: formData.get("nombre"),
    email: formData.get("email"),
    rol: formData.get("rol"),
    sector: formData.get("sector") || null,
    vendedorId: formData.get("vendedorId") || null,
    permisos: formData.getAll("permisos").filter(esPermiso),
  });
}

/**
 * Deja solo lo que corresponde al rol: sector para operario, vendedor para vendedor.
 * Los permisos se guardan solo si difieren de los del rol (el admin siempre tiene todos).
 */
function segunRol(d: Datos) {
  return {
    nombre: d.nombre,
    email: d.email,
    rol: d.rol,
    sector: d.rol === "operario" ? d.sector : null,
    vendedorId: d.rol === "vendedor" ? d.vendedorId : null,
    permisos: permisosAGuardar(d.rol, d.permisos),
  };
}

/** Mensaje de error si el email ya es de otro usuario o el vendedor no sirve; null si esta todo bien. */
async function validarUnicos(d: ReturnType<typeof segunRol>, idPropio: number | null): Promise<string | null> {
  const otroEmail = await db
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(idPropio === null ? eq(usuarios.email, d.email) : and(eq(usuarios.email, d.email), ne(usuarios.id, idPropio)))
    .limit(1);
  if (otroEmail.length > 0) return "Ya existe un usuario con ese email.";

  if (d.vendedorId !== null) {
    const [v] = await db.select({ activo: vendedores.activo }).from(vendedores).where(eq(vendedores.id, d.vendedorId)).limit(1);
    if (!v) return "El vendedor elegido no existe.";
    if (!v.activo) return "El vendedor elegido está inactivo.";
    const otro = await db
      .select({ id: usuarios.id })
      .from(usuarios)
      .where(idPropio === null ? eq(usuarios.vendedorId, d.vendedorId) : and(eq(usuarios.vendedorId, d.vendedorId), ne(usuarios.id, idPropio)))
      .limit(1);
    if (otro.length > 0) return "Ese vendedor ya tiene usuario.";
  }
  return null;
}

export async function crearUsuario(_prev: UsuarioState, formData: FormData): Promise<UsuarioState> {
  await requerirAdmin();
  const r = leerDatos(formData);
  if (!r.success) return { error: r.error.issues[0].message };
  const pass = password.safeParse(formData.get("password"));
  if (!pass.success) return { error: pass.error.issues[0].message };

  const datos = segunRol(r.data);
  const problema = await validarUnicos(datos, null);
  if (problema) return { error: problema };

  try {
    await db.insert(usuarios).values({ ...datos, passwordHash: await bcrypt.hash(pass.data, 12) });
  } catch (e) {
    if (esViolacionUnica(e)) return { error: "Ese email o ese vendedor ya están en uso." };
    throw e;
  }
  revalidatePath("/usuarios");
  return { ok: `Usuario ${datos.nombre} creado.` };
}

export async function editarUsuario(_prev: UsuarioState, formData: FormData): Promise<UsuarioState> {
  const yo = await requerirAdmin();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { error: "Usuario inválido." };
  const r = leerDatos(formData);
  if (!r.success) return { error: r.error.issues[0].message };

  const datos = segunRol(r.data);
  if (id === yo.id && datos.rol !== "admin") return { error: "No podés quitarte el rol de administrador." };
  const problema = await validarUnicos(datos, id);
  if (problema) return { error: problema };

  try {
    await db.update(usuarios).set(datos).where(eq(usuarios.id, id));
  } catch (e) {
    if (esViolacionUnica(e)) return { error: "Ese email o ese vendedor ya están en uso." };
    throw e;
  }
  revalidatePath("/usuarios");
  return { ok: "Usuario actualizado." };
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
