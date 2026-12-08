import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { ESTADOS_PRESUPUESTO } from "@/db/schema";
import { getUsuarioActual } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { ETIQUETA_ESTADO_OT } from "@/lib/ot/opciones";
import { ordenesDePresupuesto } from "@/lib/ordenes";
import { cargarPresupuesto } from "@/lib/presupuestos";
import { cambiarEstadoPresupuesto } from "../actions";
import { ClipboardPlus, Copy, FileDown, Pencil } from "lucide-react";

export default function PresupuestoPage({ params }: PageProps<"/presupuestos/[id]">) {
  return (
    <AppShell active="/presupuestos" title="Presupuesto" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando presupuesto…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "long", timeZone: "America/Argentina/Buenos_Aires" });

const ETIQUETA_ESTADO: Record<(typeof ESTADOS_PRESUPUESTO)[number], string> = {
  borrador: "Borrador",
  enviado: "Enviado",
  aceptado: "Aceptado",
  rechazado: "Rechazado",
};

async function Contenido({ params }: { params: PageProps<"/presupuestos/[id]">["params"] }) {
  const usuario = await getUsuarioActual();
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();

  // Las ordenes de trabajo son solo para el admin.
  const esAdmin = usuario.rol === "admin";
  const [pres, ordenes] = await Promise.all([cargarPresupuesto(n), esAdmin ? ordenesDePresupuesto(n) : []]);
  if (!pres) notFound();
  const { p, cliente, vendedor, items, total, vence } = pres;

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl">Presupuesto {p.numero}</h2>
          <p className="mt-1 text-sm">
            {fecha.format(p.creadoEn)} · Vendedor: {vendedor} · Válido hasta {fecha.format(vence)}
          </p>
        </div>
        <span className="rounded-btn bg-tint px-3 py-1 text-sm font-semibold text-brand">
          {ETIQUETA_ESTADO[p.estado]}
        </span>
      </div>

      <section className="grid grid-cols-1 gap-4 rounded-btn border border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Cliente</p>
          <p className="font-semibold text-strong">{cliente.razonSocial}</p>
          {cliente.cuit && <p className="text-sm">CUIT {formatearCuit(cliente.cuit)}</p>}
          {cliente.condicionIva && <p className="text-sm">{cliente.condicionIva}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Condición de venta</p>
          <p className="font-semibold text-strong">{p.condicion}</p>
          <p className="text-sm">{p.conFactura ? "Con factura" : "Sin factura"}</p>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Dólar de cotización</p>
          <p className="font-semibold text-strong">{peso.format(p.dolar)}</p>
          <p className="text-sm">Parámetros v{p.parametrosId}</p>
        </div>
        {p.notas && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Notas</p>
            <p className="text-sm">{p.notas}</p>
          </div>
        )}
      </section>

      <div className="overflow-x-auto rounded-btn border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-tint text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Detalle</th>
              <th className="px-4 py-3">Medida</th>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3">Impresión</th>
              <th className="px-4 py-3 text-right">Precio</th>
              <th className="px-4 py-3 text-right">Cantidad</th>
              <th className="px-4 py-3 text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => {
              const e = it.entrada;
              const por = e.unidadVenta === "Unid" ? "u." : "kg";
              return (
                <tr key={it.id} className="border-t border-line align-top">
                  <td className="px-4 py-3">{it.orden}</td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-strong">{it.descripcion ?? "—"}</span>
                    {it.codigoInterno && <span className="block text-xs">Cód. {it.codigoInterno}</span>}
                    {e.confeccion && <span className="block text-xs">{e.confeccion}</span>}
                    {esAdmin && p.estado === "aceptado" && (
                      <Link href={`/ordenes/nueva?presupuestoItem=${it.id}`} className="mt-1 block text-xs font-semibold text-brand hover:underline">
                        <ClipboardPlus size={14} className="mr-1 inline-block align-[-2px]" aria-hidden="true" />
                        Generar OT
                      </Link>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {e.ancho} × {e.largo} cm{e.fuelle ? ` (fuelle ${e.fuelle})` : ""}, {e.micrones} mic
                  </td>
                  <td className="px-4 py-3">
                    {e.material}
                    {e.colorMaster && <span className="block text-xs">{e.colorMaster} {Math.round(e.masterPct * 1000) / 10}%</span>}
                  </td>
                  <td className="px-4 py-3">
                    {e.colores === 0 ? "Sin impresión" : `${e.colores} color${e.colores === 1 ? "" : "es"}, ${e.caras} cara${e.caras === 1 ? "" : "s"}`}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-strong">
                    {peso.format(it.precio)} <span className="text-xs font-normal">/{por}</span>
                  </td>
                  <td className="px-4 py-3 text-right">{it.cantidad ?? "—"}</td>
                  <td className="px-4 py-3 text-right">{it.cantidad ? peso.format(it.cantidad * it.precio) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-tint">
              <td colSpan={7} className="px-4 py-3 text-right font-semibold">Total (no incluye IVA)</td>
              <td className="px-4 py-3 text-right text-lg font-bold text-brand">{peso.format(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>

      {ordenes.length > 0 && (
        <section className="rounded-btn border border-line p-4 text-sm">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground/70">Órdenes de trabajo</p>
          <ul className="flex flex-col gap-1">
            {ordenes.map((ot) => {
              const item = items.find((it) => it.id === ot.presupuestoItemId);
              return (
                <li key={ot.id}>
                  <Link href={`/ordenes/${ot.id}`} className="font-semibold text-brand hover:underline">
                    OT {ot.numero}
                  </Link>{" "}
                  · {ot.trabajo}
                  {item && ` · ítem ${item.orden}`} · {ETIQUETA_ESTADO_OT[ot.estado]}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <details className="rounded-btn border border-line p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-brand">Costos por ítem</summary>
          <ul className="mt-3 flex flex-col gap-1">
            {items.map((it) => (
              <li key={it.id}>
                Ítem {it.orden}: total cada 1000 m {peso.format(it.resultado.total)} · costo por{" "}
                {it.entrada.unidadVenta === "Unid" ? "unidad" : "kg"}{" "}
                {peso.format(it.entrada.unidadVenta === "Unid" ? it.resultado.precioUnidad["Costo"] : it.resultado.precioKg["Costo"])}
              </li>
            ))}
          </ul>
        </details>

      <div className="flex flex-wrap items-center gap-3">
        <a href={`/presupuestos/${p.id}/pdf`} target="_blank" rel="noopener" className="btn btn-primary">
          <FileDown size={18} aria-hidden="true" /> Descargar PDF
        </a>
        <Link href={`/presupuestos/nuevo?duplicar=${p.id}`} className="btn btn-secondary">
          <Copy size={18} aria-hidden="true" /> Duplicar
        </Link>
        {p.estado === "borrador" && (
          <Link href={`/presupuestos/${p.id}/editar`} className="btn btn-secondary">
            <Pencil size={18} aria-hidden="true" /> Editar
          </Link>
        )}
        {ESTADOS_PRESUPUESTO.filter((s) => s !== p.estado).map((s) => (
          <form key={s} action={cambiarEstadoPresupuesto}>
            <input type="hidden" name="id" value={p.id} />
            <input type="hidden" name="estado" value={s} />
            <button type="submit" className="btn btn-secondary">Marcar como {ETIQUETA_ESTADO[s].toLowerCase()}</button>
          </form>
        ))}
        <Link href="/presupuestos" className="ml-auto text-sm font-semibold text-brand hover:underline">
          ← Volver al listado
        </Link>
      </div>
    </div>
  );
}
