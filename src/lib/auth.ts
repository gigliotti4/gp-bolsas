import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios, type ROLES } from "@/db/schema";
import type { Sector } from "./ot/opciones";
import { inicioSegunPermisos, permisosEfectivos, type Permiso } from "./permisos";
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
  /** Permisos efectivos (los del rol, ajustados por el admin). El admin tiene todos. */
  permisos: Permiso[];
};

export const ETIQUETA_ROL: Record<Rol, string> = {
  admin: "Administrador",
  vendedor: "Vendedor",
  operario: "Operario",
};

/** Pantalla de inicio segun lo que puede hacer: oficina, tablet o "sin acceso". */
export function inicioDe(usuario: Pick<UsuarioSesion, "permisos">): string {
  return inicioSegunPermisos(usuario.permisos);
}

export function tienePermiso(usuario: Pick<UsuarioSesion, "permisos">, ...alguno: Permiso[]): boolean {
  return alguno.some((p) => usuario.permisos.includes(p));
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

  return {
    id: u.id,
    nombre: u.nombre,
    email: u.email,
    rol: u.rol,
    sector: u.sector,
    vendedorId: u.vendedorId,
    permisos: permisosEfectivos(u.rol, u.permisos),
  };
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
 * Usuario logueado con al menos uno de los permisos indicados; si no tiene
 * ninguno, lo manda a su pantalla de inicio (asi un operario nunca ve la oficina).
 */
export async function requerirPermiso(...alguno: Permiso[]): Promise<UsuarioSesion> {
  const u = await getUsuarioActual();
  if (!tienePermiso(u, ...alguno)) redirect(inicioDe(u));
  return u;
}

/** Solo el administrador: gestion de usuarios y permisos (no se delega). */
export async function requerirAdmin(): Promise<UsuarioSesion> {
  const u = await getUsuarioActual();
  if (u.rol !== "admin") redirect(inicioDe(u));
  return u;
}
