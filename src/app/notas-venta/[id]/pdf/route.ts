import { readFile } from "node:fs/promises";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { formatearCuit } from "@/lib/cuit";
import { domicilioCliente, formatearNumeroNotaVenta, importeEnLetras } from "@/lib/nota-venta";
import { cargarNotaVenta } from "@/lib/notas-venta";
import { NotaVentaPdf } from "@/lib/pdf/NotaVentaPdf";
import { limpiarNombre, respuestaPdf, usuarioConPermiso } from "@/lib/pdf/respuesta";
import { presupuestoAlAlcance } from "@/lib/permisos";

export async function GET(_req: Request, ctx: RouteContext<"/notas-venta/[id]/pdf">) {
  // La verificacion real de la sesion se hace aca: un route handler no pasa por la pagina.
  const usuario = await usuarioConPermiso("presupuestos.ver");
  if (usuario instanceof Response) return usuario;

  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("No encontrado", { status: 404 });
  const nv = await cargarNotaVenta(n);
  if (!nv || !presupuestoAlAlcance(usuario, nv.presupuesto.vendedorId)) return new Response("No encontrado", { status: 404 });

  const { nota, cliente } = nv;
  const numero = formatearNumeroNotaVenta(nota.puntoVenta, nota.numero);
  const documento = cliente.cuit
    ? `CUIT: ${formatearCuit(cliente.cuit)}`
    : cliente.numeroDocumento
      ? `${cliente.tipoDocumento ?? "DNI"}: ${cliente.numeroDocumento}`
      : null;

  const buffer = await renderToBuffer(
    NotaVentaPdf({
      d: {
        numero,
        fecha: nota.fecha,
        anulada: nota.estado === "anulada",
        vendedor: nota.vendedor,
        condicionVenta: nota.condicionVenta,
        condicionEntrega: nota.condicionEntrega,
        observaciones: nota.observaciones,
        cliente: {
          razonSocial: cliente.razonSocial,
          documento,
          condicionIva: cliente.condicionIva,
          domicilio: domicilioCliente(cliente),
          telefono: cliente.telefono,
        },
        renglones: nv.items.map((it) => ({
          orden: it.orden,
          codigo: it.codigo,
          descripcion: it.descripcion,
          cantidad: it.cantidad,
          unidad: it.unidad,
          precio: it.precio,
          subtotal: it.subtotal,
        })),
        total: nota.total,
        totalEnLetras: importeEnLetras(nota.total),
        presupuesto: nv.presupuesto.numero,
        logo: await readFile(path.join(process.cwd(), "public", "brand", "logo-completo.png")),
      },
    }),
  );
  return respuestaPdf(buffer, `NV_${numero}-${limpiarNombre(cliente.razonSocial)}`);
}
