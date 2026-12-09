import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios, type ROLES } from "@/db/schema";
import type { Sector } from "./ot/opciones";
import {
  COOKIE_SESION,
  DURACION_SESION_S,
  firmarSesion,
  verificarSesion,
} from "./session-token";

export type Rol = (typeof ROLES)[number];

export type UsuarioSesion = {
  id: number;
  nombre: string;
  email: string;
  rol: Rol;
  /** Solo operarios: sector de la tablet. */
  sector: Sector | null;
  /** Solo vendedores: su fila en `vendedores` (la de los clientes asignados). */
  vendedorId: number | null;
};

export const ETIQUETA_ROL: Record<Rol, string> = {
  admin: "Administrador",
  vendedor: "Vendedor",
  operario: "Operario",
};

/** Pantalla de inicio segun el rol: el operario va directo a su tablet. */
export function inicioSegunRol(rol: Rol): string {
  return rol === "operario" ? "/produccion" : "/";
}

export async function crearSesion(userId: number) {
  const token = await firmarSesion(userId);
  (await cookies()).set(COOKIE_SESION, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: DURACION_SESION_S,
  });
}

export async function borrarSesion() {
  (await cookies()).delete(COOKIE_SESION);
}

/** Usuario de la sesion verificado contra la base (existe y esta activo), o null. */
export const getUsuarioOpcional = cache(async (): Promise<UsuarioSesion | null> => {
  const token = (await cookies()).get(COOKIE_SESION)?.value;
  const uid = await verificarSesion(token);
  if (uid === null) return null;

  const [u] = await db.select().from(usuarios).where(eq(usuarios.id, uid)).limit(1);
  if (!u || !u.activo) return null;

  return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, sector: u.sector, vendedorId: u.vendedorId };
});

/**
 * Usuario logueado. Si no hay sesion valida redirige a /login.
 * Se deduplica por request.
 */
export const getUsuarioActual = cache(async (): Promise<UsuarioSesion> => {
  const u = await getUsuarioOpcional();
  if (!u) redirect("/login");
  return u;
});

/**
 * Usuario logueado con uno de los roles indicados; si no, lo manda a su
 * pantalla de inicio (asi un operario nunca ve la oficina ni al reves).
 */
export async function requerirRol(...roles: Rol[]): Promise<UsuarioSesion> {
  const u = await getUsuarioActual();
  if (!roles.includes(u.rol)) redirect(inicioSegunRol(u.rol));
  return u;
}

/** Para paginas y acciones que solo puede usar el duenio. */
export function requerirAdmin(): Promise<UsuarioSesion> {
  return requerirRol("admin");
}

/** Presupuestos, clientes e inicio: admin y vendedores. */
export function requerirOficina(): Promise<UsuarioSesion> {
  return requerirRol("admin", "vendedor");
}
