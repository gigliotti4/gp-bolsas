import "server-only";
import { getUsuarioOpcional, type Rol } from "@/lib/auth";

/**
 * Chequeo de sesion para los route handlers de PDF de las OT: un route handler
 * no pasa por la pagina, asi que verifica por su cuenta. Devuelve la respuesta
 * de error, o null si el usuario tiene uno de los roles pedidos.
 */
export async function rechazarSiNoRol(...roles: Rol[]): Promise<Response | null> {
  const u = await getUsuarioOpcional();
  if (!u) return new Response("No autorizado", { status: 401 });
  if (!roles.includes(u.rol)) return new Response("Sin permiso para este documento", { status: 403 });
  return null;
}

export function rechazarSiNoAdmin(): Promise<Response | null> {
  return rechazarSiNoRol("admin");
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
