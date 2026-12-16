import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ClipboardPlus, FileDown, Pencil } from "lucide-react";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { comprobantes, presupuestoItems } from "@/db/schema";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { domicilioCliente, formatearNumeroNotaVenta, importeEnLetras, renglonDesdeItem } from "@/lib/nota-venta";
import { cargarNotaVenta } from "@/lib/notas-venta";
import { ordenesDePresupuesto } from "@/lib/ordenes";
import { ETIQUETA_ESTADO_OT } from "@/lib/ot/opciones";
import { presupuestoAlAlcance } from "@/lib/permisos";
import { BotonAnular } from "./BotonAnular";

export default function NotaVentaPage({ params }: PageProps<"/notas-venta/[id]">) {
  return (
    <AppShell active="/notas-venta" title="Nota de venta" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando nota de venta…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const cant = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(n);
const fechaAr = (iso: string) => {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

async function Contenido({ params }: { params: PageProps<"/notas-venta/[id]">["params"] }) {
  const usuario = await requerirPermiso("presupuestos.ver");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const nv = await cargarNotaVenta(n);
  if (!nv || !presupuestoAlAlcance(usuario, nv.presupuesto.vendedorId)) notFound();
  const { nota, cliente, items } = nv;
  const anulada = nota.estado === "anulada";
  const puedeEditar = tienePermiso(usuario, "presupuestos.editar");
  // Se modifica hasta que se factura: despues el ajuste va por nota de credito o debito.
  const [factura] =
    !anulada && puedeEditar
      ? await db.select({ id: comprobantes.id }).from(comprobantes).where(eq(comprobantes.presupuestoId, nota.presupuestoId)).limit(1)
      : [];
  const modificable = !anulada && puedeEditar && !factura;
  // De la nota se pasa directo a la OT de cada renglon (o a crearla si no tiene).
  const veOrdenes = tienePermiso(usuario, "ordenes.ver");
  const creaOrdenes = tienePermiso(usuario, "ordenes.editar");
  const ordenes = veOrdenes ? (await ordenesDePresupuesto(nota.presupuestoId)).filter((o) => o.estado !== "cancelada") : [];
  const otsDe = (itemId: number | null) => (itemId === null ? [] : ordenes.filter((o) => o.presupuestoItemId === itemId));
  // Precio del item en el presupuesto, para marcar los renglones que lo cambiaron.
  const idsItems = items.flatMap((it) => (it.presupuestoItemId === null ? [] : [it.presupuestoItemId]));
  const precioItem = new Map(
    idsItems.length === 0
      ? []
      : (await db.select().from(presupuestoItems).where(inArray(presupuestoItems.id, idsItems))).map((it) => [it.id, renglonDesdeItem(it).precio]),
  );
  const domicilio = domicilioCliente(cliente);

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl">Nota de venta N° {formatearNumeroNotaVenta(nota.puntoVenta, nota.numero)}</h2>
          <p className="mt-1 text-sm">
            {fechaAr(nota.fecha)} · Presupuesto{" "}
            <Link href={`/presupuestos/${nv.presupuesto.id}`} className="font-semibold text-brand hover:underline">
              {nv.presupuesto.numero}
            </Link>{" "}
            · Emitida por {nv.creadoPor}
          </p>
        </div>
        {anulada && <span className="rounded-btn aviso-error px-3 py-1 text-sm font-semibold">Anulada</span>}
      </div>

      <section className="grid grid-cols-1 gap-4 rounded-btn border border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Cliente</p>
          <p className="font-semibold text-strong">{cliente.razonSocial}</p>
          {cliente.cuit && <p className="text-sm">CUIT {formatearCuit(cliente.cuit)}</p>}
          {cliente.condicionIva && <p className="text-sm">{cliente.condicionIva}</p>}
        </div>
        <div className="text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Domicilio</p>
          <p>{domicilio ?? "—"}</p>
          {cliente.telefono && <p>Tel: {cliente.telefono}</p>}
        </div>
        <div className="text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Condiciones</p>
          <p>Venta: {nota.condicionVenta}</p>
          <p>Entrega: {nota.condicionEntrega}</p>
        </div>
        <div className="text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Vendedor</p>
          <p>{nota.vendedor ?? "—"}</p>
          {nota.observaciones && <p className="mt-1">Obs.: {nota.observaciones}</p>}
        </div>
      </section>

      <div className="overflow-x-auto rounded-btn border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-tint text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">#</th>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Descripción</th>
              {veOrdenes && <th className="px-4 py-3">OT</th>}
              <th className="px-4 py-3 text-right">Cantidad</th>
              <th className="px-4 py-3 text-right">Precio</th>
              <th className="px-4 py-3 text-right">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it) => (
              <tr key={it.id} className="border-t border-line align-top">
                <td className="px-4 py-3">{it.orden}</td>
                <td className="px-4 py-3">{it.codigo ?? "—"}</td>
                <td className="px-4 py-3">{it.descripcion}</td>
                {veOrdenes && (
                  <td className="px-4 py-3 text-xs">
                    {otsDe(it.presupuestoItemId).map((o) => (
                      <Link key={o.id} href={`/ordenes/${o.id}`} className="block font-semibold text-brand hover:underline">
                        OT {o.numero} · {ETIQUETA_ESTADO_OT[o.estado]}
                      </Link>
                    ))}
                    {it.presupuestoItemId !== null && otsDe(it.presupuestoItemId).length === 0 && !anulada && creaOrdenes && (
                      <Link href={`/ordenes/nueva?presupuestoItem=${it.presupuestoItemId}&nota=${nota.id}`} className="inline-flex items-center gap-1 font-semibold text-brand hover:underline">
                        <ClipboardPlus size={14} aria-hidden="true" /> Crear OT
                      </Link>
                    )}
                    {it.presupuestoItemId === null && "—"}
                  </td>
                )}
                <td className="px-4 py-3 text-right">
                  {cant(it.cantidad)} {it.unidad === "Kg" ? "kg" : "u."}
                </td>
                <td className="px-4 py-3 text-right">
                  {peso.format(it.precio)}
                  {it.presupuestoItemId !== null && precioItem.has(it.presupuestoItemId) && precioItem.get(it.presupuestoItemId) !== it.precio && (
                    <span className="block text-xs text-danger">Presupuesto: {peso.format(precioItem.get(it.presupuestoItemId)!)}</span>
                  )}
                </td>
                <td className="px-4 py-3 text-right font-semibold text-strong">{peso.format(it.subtotal)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-tint">
              <td colSpan={veOrdenes ? 6 : 5} className="px-4 py-3 text-right font-semibold">
                Importe total (no incluye IVA)
              </td>
              <td className={`px-4 py-3 text-right text-lg font-bold text-brand ${anulada ? "line-through" : ""}`}>{peso.format(nota.total)}</td>
            </tr>
            <tr className="border-t border-line text-xs">
              <td colSpan={veOrdenes ? 7 : 6} className="px-4 py-2 text-right">
                {importeEnLetras(nota.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <a href={`/notas-venta/${nota.id}/pdf`} target="_blank" rel="noopener" className="btn btn-primary">
          <FileDown size={18} aria-hidden="true" /> Descargar PDF
        </a>
        {modificable && (
          <Link href={`/notas-venta/${nota.id}/editar`} className="btn btn-secondary">
            <Pencil size={18} aria-hidden="true" /> Modificar
          </Link>
        )}
        {!anulada && puedeEditar && !factura && <BotonAnular id={nota.id} />}
        {!anulada && puedeEditar && factura && (
          <span className="text-xs text-foreground/70">Ya está facturada: el ajuste va por nota de crédito o débito.</span>
        )}
        <Link href="/notas-venta" className="ml-auto text-sm font-semibold text-brand hover:underline">
          ← Volver al listado
        </Link>
      </div>
    </div>
  );
}
