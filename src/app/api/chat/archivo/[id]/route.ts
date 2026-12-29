import { getUsuarioOpcional } from "@/lib/auth";
import { nombreDescarga } from "@/lib/archivo-ot";
import { leerIdChat } from "@/lib/chat";
import { archivoDeChat } from "@/lib/chat-datos";

/** Archivo de un mensaje del chat, solo para quien puede ver ese mensaje. Se abre en el navegador. */
export async function GET(_req: Request, { params }: RouteContext<"/api/chat/archivo/[id]">) {
  const usuario = await getUsuarioOpcional();
  if (!usuario) return new Response("No autorizado", { status: 401 });
  const id = leerIdChat((await params).id);
  const archivo = id === null ? null : await archivoDeChat(usuario.id, id);
  if (!archivo) return new Response("No encontrado", { status: 404 });
  return new Response(Buffer.from(archivo.datos, "base64"), {
    headers: {
      "Content-Type": archivo.mime,
      "Content-Disposition": `inline; filename="${nombreDescarga(archivo.nombre)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
