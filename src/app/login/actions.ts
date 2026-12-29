"use server";

import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { borrarSesion, crearSesion } from "@/lib/auth";
import { COOKIE_PUSH, quitarDispositivo, soltarSiEsDeOtro } from "@/lib/push-datos";
import { inicioSegunPermisos, permisosEfectivos } from "@/lib/permisos";

export type LoginState = { error?: string; email?: string } | undefined;

const esquema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

// Hash de relleno para que el tiempo de respuesta no delate si el email existe.
const HASH_FALSO = bcrypt.hashSync("relleno-sin-uso", 12);

// Limite de intentos por email, en memoria (suficiente para 3 usuarios, una instancia).
const intentos = new Map<string, { n: number; desde: number }>();
const MAX_INTENTOS = 5;
const VENTANA_MS = 15 * 60 * 1000;

function bloqueado(clave: string): boolean {
  const r = intentos.get(clave);
  if (!r) return false;
  if (Date.now() - r.desde > VENTANA_MS) {
    intentos.delete(clave);
    return false;
  }
  return r.n >= MAX_INTENTOS;
}

function registrarFallo(clave: string) {
  const r = intentos.get(clave);
  if (!r || Date.now() - r.desde > VENTANA_MS) intentos.set(clave, { n: 1, desde: Date.now() });
  else r.n += 1;
}

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const datos = esquema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  const emailTipeado = String(formData.get("email") ?? "");
  if (!datos.success) return { error: "Ingresá un email y una contraseña válidos.", email: emailTipeado };
  const { email, password } = datos.data;

  if (bloqueado(email)) {
    return { error: "Demasiados intentos. Esperá unos minutos y volvé a probar.", email: emailTipeado };
  }

  const [u] = await db.select().from(usuarios).where(eq(usuarios.email, email)).limit(1);
  const ok = await bcrypt.compare(password, u?.passwordHash ?? HASH_FALSO);

  if (!u || !u.activo || !ok) {
    registrarFallo(email);
    return { error: "Email o contraseña incorrectos.", email: emailTipeado };
  }

  intentos.delete(email);
  await crearSesion(u.id);
  // Entro otra persona en este dispositivo: el anterior deja de recibir notificaciones aca.
  const dispositivo = (await cookies()).get(COOKIE_PUSH)?.value;
  if (dispositivo) await soltarSiEsDeOtro(dispositivo, u.id);
  redirect(inicioSegunPermisos(permisosEfectivos(u.rol, u.permisos)));
}

export async function logout() {
  const galletas = await cookies();
  const dispositivo = galletas.get(COOKIE_PUSH)?.value;
  if (dispositivo) {
    await quitarDispositivo(dispositivo);
    galletas.delete(COOKIE_PUSH);
  }
  await borrarSesion();
  redirect("/login");
}
