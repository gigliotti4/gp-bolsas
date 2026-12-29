"use server";

import { getUsuarioActual } from "@/lib/auth";
import { ARCHIVO_OT_MAX_BYTES, mimeDeContenido, validarArchivoOt } from "@/lib/archivo-ot";
import { EXTENSION_VOZ, MAX_TEXTO_CHAT, esReaccionValida, leerIdChat, limpiarTextoChat, mimeDeVoz, type ReaccionChat } from "@/lib/chat";
import { guardarMensaje, marcarEscribiendo, marcarLeidoHasta, reaccionarMensaje } from "@/lib/chat-datos";
import { avisarMensaje } from "@/lib/push-avisos";

/** El chat es de todos los usuarios activos: no pide un permiso aparte. */
export async function enviarMensaje(con: number, texto: string): Promise<{ error?: string }> {
  const usuario = await getUsuarioActual();
  const destino = leerIdChat(con);
  const limpio = limpiarTextoChat(texto);
  if (destino === null) return { error: "Conversación inválida." };
  if (limpio === null) return { error: `Escribí un mensaje de hasta ${MAX_TEXTO_CHAT} caracteres.` };
  const id = await guardarMensaje(usuario.id, destino, limpio);
  if (id === null) return { error: "Ese usuario no puede recibir mensajes." };
  avisarMensaje(id);
  return {};
}

export async function marcarLeido(con: number, hasta: number): Promise<void> {
  const usuario = await getUsuarioActual();
  const destino = leerIdChat(con);
  const id = leerIdChat(hasta);
  if (destino === null || id === null) return;
  await marcarLeidoHasta(usuario.id, destino, id);
}

/** Mensaje con un archivo (PDF, JPG o PNG de hasta 4 MB) o una nota de voz; el texto es optativo. */
export async function enviarArchivo(formData: FormData): Promise<{ error?: string }> {
  const usuario = await getUsuarioActual();
  const destino = leerIdChat(Number(formData.get("con")));
  const archivo = formData.get("archivo");
  const bruto = formData.get("texto");
  const texto = typeof bruto === "string" && bruto.trim() ? limpiarTextoChat(bruto) : "";
  if (destino === null) return { error: "Conversación inválida." };
  if (texto === null) return { error: `El texto puede tener hasta ${MAX_TEXTO_CHAT} caracteres.` };
  if (!(archivo instanceof File)) return { error: "Elegí un archivo." };
  const problema = validarArchivoOt(archivo);
  if (problema) return { error: problema };
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  if (bytes.length > ARCHIVO_OT_MAX_BYTES) return { error: "El archivo es demasiado grande." };
  // Nota de voz (`voz=1`): audio grabado en el navegador; si no, un documento o una imagen.
  const voz = formData.get("voz") === "1" ? mimeDeVoz(bytes) : null;
  if (formData.get("voz") === "1" && !voz) return { error: "No se pudo leer la grabación. Probá de nuevo." };
  const mime = voz ?? mimeDeContenido(bytes);
  if (!mime) return { error: "Solo se pueden mandar PDF, JPG o PNG." };
  const nombre = voz ? `nota-de-voz.${EXTENSION_VOZ[voz]}` : (archivo.name || "archivo").replace(/[\u0000-\u001f]/g, "").slice(0, 120);
  const id = await guardarMensaje(usuario.id, destino, texto, { nombre, mime, tamano: bytes.length, datos: Buffer.from(bytes).toString("base64") });
  if (id === null) return { error: "Ese usuario no puede recibir mensajes." };
  avisarMensaje(id);
  return {};
}

/** Avisa que se esta escribiendo (el navegador lo manda cada pocos segundos mientras se tipea). */
export async function avisarEscribiendo(con: number): Promise<void> {
  const usuario = await getUsuarioActual();
  const destino = leerIdChat(con);
  if (destino === null || destino === usuario.id) return;
  marcarEscribiendo(usuario.id, usuario.nombre, destino);
}

/** Reaccion con emoji (una de `REACCIONES_CHAT`) o null para sacarla. */
export async function reaccionar(mensajeId: number, emoji: string | null): Promise<{ error?: string; reacciones?: ReaccionChat[] }> {
  const usuario = await getUsuarioActual();
  const id = leerIdChat(mensajeId);
  if (id === null || (emoji !== null && !esReaccionValida(emoji))) return { error: "Reacción inválida." };
  const reacciones = await reaccionarMensaje(usuario.id, id, emoji);
  return reacciones ? { reacciones } : { error: "No se encontró el mensaje." };
}
