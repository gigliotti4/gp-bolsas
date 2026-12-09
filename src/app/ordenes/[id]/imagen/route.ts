import { rechazarSiNoPermiso } from "@/lib/pdf/respuesta";
import { imagenConDatos } from "@/lib/imagenes-ot";

/** Foto/boceto de la bolsa de la OT. La tablet del operario tambien la ve. */
export async function GET(_req: Request, ctx: RouteContext<"/ordenes/[id]/imagen">) {
  const rechazo = await rechazarSiNoPermiso("ordenes.ver", "produccion.tablet");
  if (rechazo) return rechazo;

  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("No encontrado", { status: 404 });
  const imagen = await imagenConDatos(n);
  if (!imagen) return new Response("No encontrado", { status: 404 });

  return new Response(new Uint8Array(imagen.datos), {
    headers: {
      "Content-Type": imagen.mime,
      "Content-Disposition": `inline; filename="${imagen.nombre.replace(/[^\w.-]+/g, "_")}"`,
      // La URL lleva una version, asi que se puede cachear sin riesgo de ver la vieja.
      "Cache-Control": "private, max-age=86400",
    },
  });
}
