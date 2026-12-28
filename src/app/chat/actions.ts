"use server";

import { getUsuarioActual } from "@/lib/auth";
import { MAX_TEXTO_CHAT, leerIdChat, limpiarTextoChat } from "@/lib/chat";
import { guardarMensaje, marcarLeidoHasta } from "@/lib/chat-datos";

/** El chat es de todos los usuarios activos: no pide un permiso aparte. */
export async function enviarMensaje(con: number, texto: string): Promise<{ error?: string }> {
  const usuario = await getUsuarioActual();
  const destino = leerIdChat(con);
  const limpio = limpiarTextoChat(texto);
  if (destino === null) return { error: "Conversación inválida." };
  if (limpio === null) return { error: `Escribí un mensaje de hasta ${MAX_TEXTO_CHAT} caracteres.` };
  if (!(await guardarMensaje(usuario.id, destino, limpio))) return { error: "Ese usuario no puede recibir mensajes." };
  return {};
}

export async function marcarLeido(con: number, hasta: number): Promise<void> {
  const usuario = await getUsuarioActual();
  const destino = leerIdChat(con);
  const id = leerIdChat(hasta);
  if (destino === null || id === null) return;
  await marcarLeidoHasta(usuario.id, destino, id);
}
