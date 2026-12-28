import { nombreDescarga } from "@/lib/archivo-ot";
import { archivoConDatos } from "@/lib/archivos-ot";
import { rechazarSiNoPermiso } from "@/lib/pdf/respuesta";

/** Un archivo adjunto de la OT (PDF o imagen), para verlo en el navegador. */
export async function GET(_req: Request, ctx: RouteContext<"/ordenes/[id]/archivos/[archivoId]">) {
  const rechazo = await rechazarSiNoPermiso("ordenes.ver", "produccion.tablet");
  if (rechazo) return rechazo;

  const { id, archivoId } = await ctx.params;
  const ordenId = Number(id);
  const n = Number(archivoId);
  if (!Number.isInteger(ordenId) || !Number.isInteger(n)) return new Response("No encontrado", { status: 404 });
  const archivo = await archivoConDatos(ordenId, n);
  if (!archivo) return new Response("No encontrado", { status: 404 });

  return new Response(new Uint8Array(archivo.datos), {
    headers: {
      // El tipo salio del contenido al guardarlo: solo PDF, JPG o PNG.
      "Content-Type": archivo.mime,
      "Content-Disposition": `inline; filename="${nombreDescarga(archivo.nombre)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
