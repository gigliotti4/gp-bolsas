"use server";

import { cookies } from "next/headers";
import { getUsuarioActual } from "@/lib/auth";
import { endpointValido, leerSuscripcion } from "@/lib/push";
import { COOKIE_PUSH, enviarPush, guardarDispositivo, quitarDispositivo } from "@/lib/push-datos";

/** Activa las notificaciones en este dispositivo, o cambia si avisa la sala general. */
export async function activarDispositivo(suscripcion: unknown, general: boolean): Promise<{ error?: string }> {
  const usuario = await getUsuarioActual();
  const s = leerSuscripcion(suscripcion);
  if (!s) return { error: "Este navegador no es compatible con las notificaciones del sistema." };
  if (!(await guardarDispositivo(usuario.id, s, general === true))) return { error: "Las notificaciones todavía no están habilitadas en el servidor." };
  (await cookies()).set(COOKIE_PUSH, s.endpoint, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return {};
}

export async function desactivarDispositivo(endpoint: unknown): Promise<void> {
  await getUsuarioActual();
  if (endpointValido(endpoint)) await quitarDispositivo(endpoint);
  (await cookies()).delete(COOKIE_PUSH);
}

/** Manda una de prueba a este dispositivo; false si no salio. */
export async function probarNotificacion(endpoint: unknown): Promise<boolean> {
  const usuario = await getUsuarioActual();
  if (!endpointValido(endpoint)) return false;
  return (await enviarPush(usuario.id, { titulo: "GP Bolsas", cuerpo: "Listo: las notificaciones llegan a este dispositivo.", url: "/", tag: "prueba" }, { endpoint })) > 0;
}
