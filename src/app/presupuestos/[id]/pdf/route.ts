import { usuarioConPermiso } from "@/lib/pdf/respuesta";
import { medidaLegible } from "@/lib/descripcion-item";
import { categoriaDe } from "@/lib/pricing/types";
import { tienePermiso } from "@/lib/auth";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { renderToBuffer } from "@react-pdf/renderer";
import { formatearCuit } from "@/lib/cuit";
import { PresupuestoPdf, type PresupuestoPdfData } from "@/lib/pdf/PresupuestoPdf";
import { cargarPresupuesto } from "@/lib/presupuestos";

export async function GET(_req: Request, ctx: RouteContext<"/presupuestos/[id]/pdf">) {
  // La verificacion real de la sesion se hace aca: un route handler no pasa por la pagina.
  // Tiene precios: solo quien ve presupuestos.
  const usuario = await usuarioConPermiso("presupuestos.ver");
  if (usuario instanceof Response) return usuario;

  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("No encontrado", { status: 404 });

  const pres = await cargarPresupuesto(n);
  if (!pres) return new Response("No encontrado", { status: 404 });
  if (!tienePermiso(usuario, "presupuestos.todos") && pres.p.vendedorId !== usuario.id) return new Response("No encontrado", { status: 404 });
  const { p, cliente, items } = pres;

  const datos: PresupuestoPdfData = {
    numero: p.numero,
    fecha: p.creadoEn,
    vence: pres.vence,
    vendedor: pres.vendedor,
    condicion: p.condicion,
    conFactura: p.conFactura,
    dolar: p.dolar,
    validezDias: p.validezDias,
    notas: p.notas,
    cliente: {
      razonSocial: cliente.razonSocial,
      cuit: cliente.cuit ? formatearCuit(cliente.cuit) : null,
      condicionIva: cliente.condicionIva,
      contacto: cliente.contacto,
      telefono: cliente.telefono,
      email: cliente.email,
    },
    items: items.map((it) => {
      const e = it.entrada;
      return {
        orden: it.orden,
        descripcion: it.descripcion,
        codigoInterno: it.codigoInterno,
        medida: medidaLegible(e),
        micrones: e.micrones,
        material: e.material,
        colorMaster: e.colorMaster,
        impresion:
          e.colores === 0
            ? "Sin impresión"
            : `${e.colores} color${e.colores === 1 ? "" : "es"}, ${e.caras} cara${e.caras === 1 ? "" : "s"}`,
        tipo: [e.confeccion, e.adicional].filter(Boolean).join(" / "),
        cantidad: it.cantidad,
        unidadVenta: e.unidadVenta,
        bobina: categoriaDe(e) === "bobina",
        precio: it.precio,
      };
    }),
    total: pres.total,
    polimero: pres.polimero,
    logo: await readFile(path.join(process.cwd(), "public", "brand", "logo-completo.png")),
  };

  const buffer = await renderToBuffer(PresupuestoPdf({ d: datos }));

  // Nombre de archivo sin caracteres raros (el nombre del cliente es dato libre).
  const cliLimpio = cliente.razonSocial
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Presupuesto-${p.numero}-${cliLimpio}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
