import { renderToBuffer } from "@react-pdf/renderer";
import { EtiquetaTransportePdf } from "@/lib/pdf/EtiquetaTransportePdf";
import { cargarLogo } from "@/lib/pdf/logo";
import { limpiarNombre, rechazarSiNoPermiso, respuestaPdf } from "@/lib/pdf/respuesta";
import { cargarOrden } from "@/lib/ordenes";

export async function GET(_req: Request, ctx: RouteContext<"/ordenes/[id]/etiqueta/pdf">) {
  const rechazo = await rechazarSiNoPermiso("ordenes.ver");
  if (rechazo) return rechazo;

  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("No encontrado", { status: 404 });
  const orden = await cargarOrden(n);
  if (!orden) return new Response("No encontrado", { status: 404 });
  const { o, cliente } = orden;

  // Sin datos de transporte cargados, se manda a completarlos.
  if (!o.datos.transporte) return Response.redirect(new URL(`/ordenes/${n}/etiqueta`, _req.url), 302);

  const buffer = await renderToBuffer(
    EtiquetaTransportePdf({ d: { numero: o.numero, fecha: new Date(), transporte: o.datos.transporte, logo: await cargarLogo() } }),
  );
  return respuestaPdf(buffer, `Etiqueta-OT-${o.numero}-${limpiarNombre(cliente.razonSocial)}`);
}
