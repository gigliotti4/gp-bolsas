import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso } from "@/lib/auth";
import { fechaCorta } from "@/lib/ot/formato";
import { cuentaDeTipo, formatoComprobante, NOMBRE_TIPO_IPN } from "@/lib/ventas-ipn";
import { obtenerVentaIpn } from "@/lib/ventas-ipn-datos";

export default function VentaPage({ params }: PageProps<"/ventas/[id]">) {
  return (
    <AppShell active="/ventas" title="Comprobante de iPN" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Detalle params={params} />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const cantidad = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

async function Detalle({ params }: { params: PageProps<"/ventas/[id]">["params"] }) {
  await requerirPermiso("facturacion");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const v = await obtenerVentaIpn(n);
  if (!v) notFound();

  const datos: [string, React.ReactNode][] = [
    ["Fecha", fechaCorta(v.fecha)],
    ["Cuenta", cuentaDeTipo(v.tipo)],
    [
      "Cliente",
      v.clienteId !== null ? (
        <Link href={`/clientes/${v.clienteId}`} className="font-semibold text-brand hover:underline">
          {v.cliente ?? v.razonSocial}
        </Link>
      ) : (
        `${v.razonSocial ?? "—"} (sin vincular)`
      ),
    ],
    ["CUIT / documento", v.documento ?? "—"],
    ["Condición IVA", v.condicionIva ?? "—"],
    ["Vendedor", v.vendedor ?? "—"],
    ["Condición de venta", v.condicionVenta ?? "—"],
    ["Condición de entrega", v.condicionEntrega ?? "—"],
    ["Lista de precios", v.listaPrecios ?? "—"],
    ["Vencimiento", v.vencimiento ? fechaCorta(v.vencimiento) : "—"],
    ["CAE", v.cae ?? "—"],
    ["Nota de venta", v.notaVenta ?? "—"],
    ["Comprobante asociado", v.numeroAsociado ? `${v.tipoAsociado ?? ""} ${v.numeroAsociado}`.trim() : "—"],
    ["Cargado en iPN", v.fechaCarga ? `${fechaCorta(v.fechaCarga.slice(0, 10))} ${v.fechaCarga.slice(11, 16)} · ${v.usuario ?? ""}` : "—"],
  ];

  return (
    <>
      <p className="mb-4 text-sm">
        <Link href="/ventas" className="font-semibold text-brand hover:underline">
          ← Volver al historial
        </Link>
      </p>
      <h2 className="mb-4 text-lg">
        {NOMBRE_TIPO_IPN[v.tipo] ?? v.tipo} <span className="font-semibold text-strong">{formatoComprobante(v.puntoVenta, v.numero)}</span>
      </h2>

      <dl className="mb-6 grid max-w-5xl grid-cols-1 gap-x-8 gap-y-2 rounded-btn border border-line p-4 text-sm sm:grid-cols-2">
        {datos.map(([k, valor]) => (
          <div key={k} className="flex justify-between gap-4 border-b border-line py-1">
            <dt className="text-foreground/70">{k}</dt>
            <dd className="text-right">{valor}</dd>
          </div>
        ))}
      </dl>

      <div className="max-w-5xl overflow-x-auto rounded-btn border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-tint text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Descripción</th>
              <th className="px-4 py-3 text-right">Cantidad</th>
              <th className="px-4 py-3 text-right">Precio unit.</th>
              <th className="px-4 py-3 text-right">Costo unit.</th>
              <th className="px-4 py-3 text-right">IVA</th>
              <th className="px-4 py-3 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {v.items.map((it) => (
              <tr key={it.id} className="border-t border-line">
                <td className="whitespace-nowrap px-4 py-3 font-semibold text-strong">{it.codigo ?? "—"}</td>
                <td className="px-4 py-3">{it.descripcion ?? "—"}</td>
                <td className="px-4 py-3 text-right">{it.cantidad !== null ? cantidad.format(it.cantidad) : "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right">{it.precioUnitario !== null ? peso.format(it.precioUnitario) : "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right">{it.costo !== null ? peso.format(it.costo) : "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right">{it.alicuota !== null ? `${cantidad.format(it.alicuota)} %` : "—"}</td>
                <td className="whitespace-nowrap px-4 py-3 text-right">{it.subtotal !== null ? peso.format(it.subtotal) : "—"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="text-sm">
            {(
              [
                ["Neto", v.neto],
                ["IVA 10,5 %", v.iva105],
                ["IVA 21 %", v.iva21],
                ["Percepciones y otros", v.otros],
                ["Total", v.total],
              ] as const
            )
              .filter(([k, n]) => n !== 0 || k === "Neto" || k === "Total")
              .map(([k, n]) => (
                <tr key={k} className="border-t border-line">
                  <td colSpan={6} className={`px-4 py-2 text-right ${k === "Total" ? "font-semibold text-strong" : ""}`}>
                    {k}
                  </td>
                  <td className={`whitespace-nowrap px-4 py-2 text-right ${k === "Total" ? "font-semibold text-strong" : ""}`}>{peso.format(n)}</td>
                </tr>
              ))}
          </tfoot>
        </table>
      </div>
      {v.observaciones && (
        <p className="mt-4 max-w-5xl rounded-btn border border-line p-4 text-sm">
          <span className="font-semibold text-strong">Observaciones:</span> {v.observaciones}
        </p>
      )}
    </>
  );
}
