import { getUsuarioOpcional } from "@/lib/auth";
import { nombreDescarga } from "@/lib/archivo-ot";
import { leerIdChat } from "@/lib/chat";
import { archivoDeChat } from "@/lib/chat-datos";

/**
 * Archivo de un mensaje del chat, solo para quien puede ver ese mensaje. Se abre en el navegador.
 * Responde rangos (`Range: bytes=`): Safari no reproduce una nota de voz si el servidor no los acepta.
 */
export async function GET(req: Request, { params }: RouteContext<"/api/chat/archivo/[id]">) {
  const usuario = await getUsuarioOpcional();
  if (!usuario) return new Response("No autorizado", { status: 401 });
  const id = leerIdChat((await params).id);
  const archivo = id === null ? null : await archivoDeChat(usuario.id, id);
  if (!archivo) return new Response("No encontrado", { status: 404 });
  const datos = Buffer.from(archivo.datos, "base64");
  const cabeceras = {
    "Content-Type": archivo.mime,
    "Content-Disposition": `inline; filename="${nombreDescarga(archivo.nombre)}"`,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private, max-age=86400",
    "Accept-Ranges": "bytes",
  };
  const rango = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
  if (rango && (rango[1] || rango[2])) {
    const total = datos.length;
    let desde = rango[1] ? Number(rango[1]) : total - Number(rango[2]);
    let hasta = rango[1] && rango[2] ? Number(rango[2]) : total - 1;
    desde = Math.max(0, desde);
    hasta = Math.min(hasta, total - 1);
    if (desde > hasta || desde >= total) {
      return new Response(null, { status: 416, headers: { ...cabeceras, "Content-Range": `bytes */${total}` } });
    }
    return new Response(datos.subarray(desde, hasta + 1), {
      status: 206,
      headers: { ...cabeceras, "Content-Range": `bytes ${desde}-${hasta}/${total}`, "Content-Length": String(hasta - desde + 1) },
    });
  }
  return new Response(datos, { headers: { ...cabeceras, "Content-Length": String(datos.length) } });
}
