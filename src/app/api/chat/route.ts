import { getUsuarioOpcional } from "@/lib/auth";
import { resumenChat } from "@/lib/chat-datos";

/** Conversaciones del usuario y mensajes sin leer (`AvisosChat`, en todas las pantallas). */
export async function GET() {
  const usuario = await getUsuarioOpcional();
  if (!usuario) return new Response("No autorizado", { status: 401 });
  return Response.json(await resumenChat(usuario.id), { headers: { "Cache-Control": "private, no-store" } });
}
