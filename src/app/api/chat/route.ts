import { getUsuarioOpcional } from "@/lib/auth";
import type { NextRequest } from "next/server";
import { marcarPresencia, resumenChat } from "@/lib/chat-datos";

/**
 * Conversaciones del usuario y mensajes sin leer (`AvisosChat`, en todas las pantallas).
 * Con `?visible=1` (la pestaña esta a la vista) ademas lo marca en linea.
 */
export async function GET(req: NextRequest) {
  const usuario = await getUsuarioOpcional();
  if (!usuario) return new Response("No autorizado", { status: 401 });
  if (req.nextUrl.searchParams.get("visible") === "1") marcarPresencia(usuario.id);
  return Response.json(await resumenChat(usuario.id), { headers: { "Cache-Control": "private, no-store" } });
}
