import type { NextRequest } from "next/server";
import { limpiarNombre, rechazarSiNoPermiso } from "@/lib/pdf/respuesta";
import { cargarArchivoPedido } from "@/lib/pedidos-web";

/**
 * Logo o vista previa que mando el visitante con un pedido web. `?descargar=1` lo baja
 * como archivo. Lo subio alguien de afuera: se sirve con el tipo validado por contenido,
 * sin dejar que el navegador adivine otro y en un sandbox (un SVG no puede correr nada).
 */
export async function GET(req: NextRequest, ctx: RouteContext<"/presupuestos/web/archivo/[id]">) {
  const rechazo = await rechazarSiNoPermiso("presupuestos.ver");
  if (rechazo) return rechazo;

  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return new Response("No encontrado", { status: 404 });
  const archivo = await cargarArchivoPedido(n);
  if (!archivo) return new Response("No encontrado", { status: 404 });

  const punto = archivo.nombre.lastIndexOf(".");
  const nombre = `${limpiarNombre(punto > 0 ? archivo.nombre.slice(0, punto) : archivo.nombre) || "archivo"}${punto > 0 ? archivo.nombre.slice(punto) : ""}`;
  const modo = req.nextUrl.searchParams.get("descargar") === "1" ? "attachment" : "inline";
  return new Response(new Uint8Array(archivo.datos), {
    headers: {
      "Content-Type": archivo.mime,
      "Content-Disposition": `${modo}; filename="${nombre}"`,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'",
      // El contenido de un archivo no cambia nunca.
      "Cache-Control": "private, max-age=86400",
    },
  });
}
