import type { NextRequest } from "next/server";
import { getUsuarioOpcional } from "@/lib/auth";
import { leerIdChat } from "@/lib/chat";
import { mensajesDe } from "@/lib/chat-datos";

/** Mensajes de una conversacion del usuario (0 = sala general); con `?antes=ID`, los anteriores. */
export async function GET(req: NextRequest, { params }: RouteContext<"/api/chat/[con]">) {
  const usuario = await getUsuarioOpcional();
  if (!usuario) return new Response("No autorizado", { status: 401 });
  const con = leerIdChat((await params).con);
  if (con === null) return new Response("Conversación inválida", { status: 400 });
  const pagina = await mensajesDe(usuario.id, con, leerIdChat(req.nextUrl.searchParams.get("antes")));
  return Response.json(pagina, { headers: { "Cache-Control": "private, no-store" } });
}
