import { renderToBuffer } from "@react-pdf/renderer";
import { cargarLogo } from "@/lib/pdf/logo";
import { OrdenTrabajoPdf, type OrdenTrabajoPdfData } from "@/lib/pdf/OrdenTrabajoPdf";
import { limpiarNombre, rechazarSiNoAdmin, respuestaPdf } from "@/lib/pdf/respuesta";
import { cargarOrden } from "@/lib/ordenes";

export async function GET(_req: Request, ctx: RouteContext<"/ordenes/[id]/pdf">) {
  const rechazo = await rechazarSiNoAdmin();
  if (rechazo) return rechazo;

  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("No encontrado", { status: 404 });
  const orden = await cargarOrden(n);
  if (!orden) return new Response("No encontrado", { status: 404 });
  const { o, cliente } = orden;

  const datos: OrdenTrabajoPdfData = {
    numero: o.numero,
    fecha: o.creadoEn,
    fechaEntrega: o.fechaEntrega,
    cliente: cliente.razonSocial,
    oc: o.oc,
    trabajo: o.trabajo,
    codigoInterno: o.codigoInterno,
    creadoPor: orden.creadoPor,
    datos: o.datos,
    calculo: o.calculo,
    logo: await cargarLogo(),
  };
  const buffer = await renderToBuffer(OrdenTrabajoPdf({ d: datos }));
  return respuestaPdf(buffer, `OT-${o.numero}-${limpiarNombre(cliente.razonSocial)}`);
}
