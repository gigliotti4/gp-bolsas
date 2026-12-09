import { renderToBuffer } from "@react-pdf/renderer";
import { medidaTexto, pesoAproxPallet } from "@/lib/ot/formato";
import { CartelPalletPdf, type CartelPalletPdfData } from "@/lib/pdf/CartelPalletPdf";
import { cargarLogo } from "@/lib/pdf/logo";
import { limpiarNombre, respuestaPdf, rechazarSiNoPermiso } from "@/lib/pdf/respuesta";
import { cargarOrden } from "@/lib/ordenes";

/** Cartel de pallet. Query: cantidad (unidades en el pallet, opcional) y obs. */
export async function GET(req: Request, ctx: RouteContext<"/ordenes/[id]/cartel">) {
  const rechazo = await rechazarSiNoPermiso("ordenes.ver");
  if (rechazo) return rechazo;

  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("No encontrado", { status: 404 });
  const orden = await cargarOrden(n);
  if (!orden) return new Response("No encontrado", { status: 404 });
  const { o, cliente } = orden;

  const sp = new URL(req.url).searchParams;
  const cantidadTxt = (sp.get("cantidad") ?? "").trim().replace(/\./g, "").replace(",", ".");
  const cantidad = cantidadTxt === "" ? null : Number(cantidadTxt);
  if (cantidad !== null && (!Number.isFinite(cantidad) || cantidad < 0)) {
    return new Response("Cantidad inválida", { status: 400 });
  }

  const datos: CartelPalletPdfData = {
    numero: o.numero,
    fecha: new Date(),
    oc: o.oc,
    cliente: cliente.razonSocial,
    codigoInterno: o.codigoInterno,
    tipo: o.datos.embalaje.tipo,
    medida: medidaTexto(o.datos, o.calculo),
    cantidad,
    pesoAprox: cantidad === null ? null : pesoAproxPallet(o.datos, o.calculo, cantidad),
    observaciones: (sp.get("obs") ?? "").slice(0, 300),
    descripcion: o.datos.descripcionMaterial || o.trabajo,
    logo: await cargarLogo(),
  };
  const buffer = await renderToBuffer(CartelPalletPdf({ d: datos }));
  return respuestaPdf(buffer, `Cartel-OT-${o.numero}-${limpiarNombre(cliente.razonSocial)}`);
}
