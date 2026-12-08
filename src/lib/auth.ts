import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import {
  COOKIE_SESION,
  DURACION_SESION_S,
  firmarSesion,
  verificarSesion,
} from "./session-token";

export type UsuarioSesion = {
  id: number;
  nombre: string;
  email: string;
  rol: "admin" | "vendedor";
};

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

  return { id: u.id, nombre: u.nombre, email: u.email, rol: u.rol };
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

/** Para paginas y acciones que solo puede usar el duenio. */
export async function requerirAdmin(): Promise<UsuarioSesion> {
  const u = await getUsuarioActual();
  if (u.rol !== "admin") redirect("/");
  return u;
}
