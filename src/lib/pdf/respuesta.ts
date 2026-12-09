import "server-only";
import { getUsuarioOpcional, tienePermiso, type UsuarioSesion } from "@/lib/auth";
import type { Permiso } from "@/lib/permisos";

/**
 * Chequeo de sesion para los route handlers (PDF, imagen): un route handler
 * no pasa por la pagina, asi que verifica por su cuenta. Devuelve la respuesta
 * de error, o el usuario si tiene alguno de los permisos pedidos.
 */
export async function usuarioConPermiso(...alguno: Permiso[]): Promise<UsuarioSesion | Response> {
  const u = await getUsuarioOpcional();
  if (!u) return new Response("No autorizado", { status: 401 });
  if (!tienePermiso(u, ...alguno)) return new Response("Sin permiso para este documento", { status: 403 });
  return u;
}

/** Igual que `usuarioConPermiso`, para los handlers que no necesitan al usuario: la respuesta de error o null. */
export async function rechazarSiNoPermiso(...alguno: Permiso[]): Promise<Response | null> {
  const r = await usuarioConPermiso(...alguno);
  return r instanceof Response ? r : null;
}

/** Nombre de archivo sin caracteres raros (el nombre del cliente es dato libre). */
export function limpiarNombre(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
}

export function respuestaPdf(buffer: Buffer, nombre: string): Response {
  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${nombre}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
