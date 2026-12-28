import { renderToBuffer } from "@react-pdf/renderer";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { maquinas } from "@/db/schema";
import { bobinasDeOrden } from "@/lib/bobinas-datos";
import QRCode from "qrcode";
import { cargarLogo } from "@/lib/pdf/logo";
import { OrdenTrabajoPdf, type OrdenTrabajoPdfData, type SectorPdf } from "@/lib/pdf/OrdenTrabajoPdf";
import { etapasDeOrden } from "@/lib/produccion";
import { limpiarNombre, respuestaPdf, rechazarSiNoPermiso } from "@/lib/pdf/respuesta";
import { cargarOrden } from "@/lib/ordenes";
import { imagenConDatos } from "@/lib/imagenes-ot";
import { formatoPdf } from "@/lib/imagen-ot";

export async function GET(req: Request, ctx: RouteContext<"/ordenes/[id]/pdf">) {
  // El operario abre la OT desde la tablet; el PDF no tiene precios.
  const rechazo = await rechazarSiNoPermiso("ordenes.ver", "produccion.tablet");
  if (rechazo) return rechazo;

  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("No encontrado", { status: 404 });
  const [orden, imagen, etapas] = await Promise.all([cargarOrden(n), imagenConDatos(n), etapasDeOrden(n)]);
  if (!orden) return new Response("No encontrado", { status: 404 });
  const { o, cliente } = orden;

  // Cada sector en produccion lleva el QR de su tarea en la tablet (/produccion/<etapa>).
  // Detras de Caddy, el host y el protocolo reales vienen en los encabezados reenviados.
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0].trim() ?? new URL(req.url).protocol.replace(":", "");
  const origen = host ? `${proto}://${host}` : new URL(req.url).origin;
  const qr: OrdenTrabajoPdfData["qr"] = {};
  const ids = etapas.map((e) => e.maquinaId).filter((x): x is number => x !== null);
  const nombres = ids.length === 0 ? [] : await db.select({ id: maquinas.id, nombre: maquinas.nombre }).from(maquinas).where(inArray(maquinas.id, ids));
  const maquinasPdf: OrdenTrabajoPdfData["maquinas"] = {};
  for (const e of etapas) {
    const m = nombres.find((x) => x.id === e.maquinaId);
    if (m) maquinasPdf[e.sector as SectorPdf] = m.nombre;
  }
  await Promise.all(
    etapas.map(async (e) => {
      qr[e.sector as SectorPdf] = await QRCode.toBuffer(`${origen}/produccion/${e.id}`, { margin: 0, width: 220, errorCorrectionLevel: "M" });
    }),
  );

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
    muestra: imagen ? { data: imagen.datos, format: formatoPdf(imagen.mime) } : null,
    qr,
    maquinas: maquinasPdf,
    bobinas: (await bobinasDeOrden(n)).map((b) => ({ numero: b.numero, metros: b.metros, kg: b.kg, impresa: b.impresaEn !== null, usada: b.consumidaEn !== null })),
  };
  const buffer = await renderToBuffer(OrdenTrabajoPdf({ d: datos }));
  return respuestaPdf(buffer, `OT-${o.numero}-${limpiarNombre(cliente.razonSocial)}`);
}
