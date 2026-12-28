import Link from "next/link";
import { medidaLegible, unidadCorta } from "@/lib/descripcion-item";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { ETIQUETA_ESTADO_OT } from "@/lib/ot/opciones";
import { ordenesDePresupuesto } from "@/lib/ordenes";
import { ETIQUETA_ESTADO_PRESUPUESTO, generaOt, transicionesPermitidas } from "@/lib/presupuesto-estados";
import { cargarPresupuesto, eventosDePresupuesto, vinculosDePresupuesto } from "@/lib/presupuestos";
import { historialDe } from "@/lib/historial-datos";
import { Historial } from "@/components/Historial";
import { comprobantesDePresupuesto, ultimoPuntoVenta } from "@/lib/comprobantes";
import { borradorFactura, hoyIso, produccionTerminada, resumenFacturacion } from "@/lib/facturacion";
import { comisionDelPresupuesto } from "@/lib/comisiones-datos";
import { ESTADOS_PRESUPUESTO_CON_NV, formatearNumeroNotaVenta, totalAFacturar } from "@/lib/nota-venta";
import { notasDePresupuesto } from "@/lib/notas-venta";
import { fraccionAPorcentaje } from "@/lib/comisiones";
import { PanelFacturacion } from "./PanelFacturacion";
import { SeguimientoPresupuesto } from "./SeguimientoPresupuesto";
import { ClipboardPlus, Copy, FileCheck, FileDown, Pencil } from "lucide-react";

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
const fechaCorta = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

/** "hace 5 días" / "hoy". */
function haceDias(d: Date): string {
  const dias = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (dias <= 0) return "hoy";
  return dias === 1 ? "hace 1 día" : `hace ${dias} días`;
}

async function Contenido({ params }: { params: PageProps<"/presupuestos/[id]">["params"] }) {
  const usuario = await requerirPermiso("presupuestos.ver");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();

  const pres = await cargarPresupuesto(n);
  if (!pres) notFound();
  // Sin "presupuestos.todos" solo ve los suyos.
  if (!tienePermiso(usuario, "presupuestos.todos") && pres.p.vendedorId !== usuario.id) notFound();

  const puedeEditar = tienePermiso(usuario, "presupuestos.editar");
  const veOrdenes = tienePermiso(usuario, "ordenes.ver");
  const creaOrdenes = tienePermiso(usuario, "ordenes.editar");
  const factura = tienePermiso(usuario, "facturacion");
  const veComision = tienePermiso(usuario, "vendedores");
  // Volver un aceptado a enviado lo hace solo el duenio.
  const esAdmin = usuario.rol === "admin";
  const [ordenes, eventos, comprobantes, puntoVenta, notasVenta, historial, vinculos] = await Promise.all([
    // Facturacion las mira para saber si termino la produccion.
    veOrdenes || factura ? ordenesDePresupuesto(n) : [],
    eventosDePresupuesto(n),
    factura ? comprobantesDePresupuesto(n) : [],
    factura ? ultimoPuntoVenta() : null,
    notasDePresupuesto(n),
    historialDe("presupuesto", n),
    vinculosDePresupuesto(n),
  ]);
  const { p, cliente, vendedor, items, total, polimero, totalCompleto, vence } = pres;
  const transiciones = puedeEditar ? transicionesPermitidas(p.estado, { esAdmin, ...vinculos }) : [];
  const otDelItem = (itemId: number) => ordenes.find((o) => o.presupuestoItemId === itemId);
  const produccionLista = produccionTerminada(ordenes.map((o) => o.estado));
  const itemsSinOt = creaOrdenes && p.estado === "aceptado" ? items.filter((it) => !otDelItem(it.id)).length : 0;
  // Facturacion: con permiso, y solo con el presupuesto aceptado.
  // Con nota de venta emitida se factura lo que dice la nota (puede estar ajustada a lo entregado).
  const aFacturar = totalAFacturar(totalCompleto, notasVenta);
  const nvEmitidas = notasVenta.filter((x) => x.estado === "emitida");
  const segunNv = nvEmitidas.length > 0 ? ` según ${nvEmitidas.map((x) => `NV ${formatearNumeroNotaVenta(x.puntoVenta, x.numero)}`).join(" y ")}` : "";
  const facturacion = factura && p.estado === "aceptado" ? resumenFacturacion(aFacturar, comprobantes) : null;
  const borrador = facturacion
    ? borradorFactura({ condicionIva: cliente.condicionIva, cuit: cliente.cuit, conFactura: p.conFactura, total: aFacturar, comprobantes })
    : null;
  // Comision del vendedor: la ve quien administra vendedores, sobre lo facturado del presupuesto aceptado.
  const comision = veComision ? await comisionDelPresupuesto(pres) : null;

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl">Presupuesto {p.numero}</h2>
          <p className="mt-1 text-sm">
            {fecha.format(p.creadoEn)} · Vendedor: {vendedor} · Válido hasta {fecha.format(vence)}
          </p>
        </div>
        <div className="text-right">
          <span className="rounded-btn bg-tint px-3 py-1 text-sm font-semibold text-brand">
            {ETIQUETA_ESTADO_PRESUPUESTO[p.estado]}
          </span>
          {p.estado !== "borrador" && (
            <p className="mt-1 text-xs text-foreground/70">
              {ETIQUETA_ESTADO_PRESUPUESTO[p.estado]} el {fechaCorta.format(p.estadoEn)} · {haceDias(p.estadoEn)}
            </p>
          )}
        </div>
      </div>

      {creaOrdenes && veOrdenes && (p.estado === "borrador" || p.estado === "enviado") && (
        <p className="rounded-btn bg-tint px-4 py-3 text-sm">
          Cuando el cliente lo confirme, generá la OT de cada ítem desde la columna Detalle: al guardar la primera, el presupuesto
          pasa a Aceptado.
        </p>
      )}
      {itemsSinOt > 0 && (
        <p className="rounded-btn aviso-atencion px-4 py-3 text-sm">
          {itemsSinOt === 1 ? "Hay 1 ítem sin orden de trabajo." : `Hay ${itemsSinOt} ítems sin orden de trabajo.`} Generala desde la
          columna Detalle.
        </p>
      )}
      {facturacion && facturacion.estado === "facturado" && (
        <p className="rounded-btn bg-tint px-4 py-3 text-sm font-semibold text-brand">Facturado completo.</p>
      )}
      {facturacion && (facturacion.estado === "sin_facturar" || facturacion.estado === "parcial") && (
        <p className="rounded-btn aviso-atencion px-4 py-3 text-sm">
          {produccionLista && <strong>Producción terminada: listo para facturar. </strong>}
          Falta facturar <strong>{peso.format(facturacion.saldo)}</strong>
          {facturacion.estado === "parcial"
            ? ` (ya se facturaron ${peso.format(facturacion.facturado)} de ${peso.format(aFacturar)}${segunNv})`
            : ` (de ${peso.format(aFacturar)}${segunNv})`}
          .
          {!p.conFactura && " El presupuesto se cotizó sin factura."} Registrá el comprobante en la sección Facturación.
        </p>
      )}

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
              const por = unidadCorta(e);
              return (
                <tr key={it.id} className="border-t border-line align-top">
                  <td className="px-4 py-3">{it.orden}</td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-strong">{it.descripcion ?? "—"}</span>
                    {it.codigoInterno && <span className="block text-xs">Cód. {it.codigoInterno}</span>}
                    {e.confeccion && <span className="block text-xs">{e.confeccion}</span>}
                    {veOrdenes && (() => {
                      const ot = otDelItem(it.id);
                      if (ot) {
                        return (
                          <Link href={`/ordenes/${ot.id}`} className="mt-1 block text-xs font-semibold text-brand hover:underline">
                            OT {ot.numero} · {ETIQUETA_ESTADO_OT[ot.estado]}
                          </Link>
                        );
                      }
                      // Generar la OT es la aceptacion del cliente: un borrador o un enviado pasan a aceptado al guardarla.
                      if (!creaOrdenes || !generaOt(p.estado)) return null;
                      return (
                        <Link
                          href={`/ordenes/nueva?presupuestoItem=${it.id}`}
                          title={p.estado === "aceptado" ? undefined : "Al guardar la OT, el presupuesto pasa a Aceptado"}
                          className="mt-1 block text-xs font-semibold text-brand hover:underline"
                        >
                          <ClipboardPlus size={14} className="mr-1 inline-block align-[-2px]" aria-hidden="true" />
                          Generar OT
                        </Link>
                      );
                    })()}
                  </td>
                  <td className="px-4 py-3">
                    {medidaLegible(e)}, {e.micrones} mic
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
            {polimero > 0 && (
              <>
                <tr className="border-t border-line text-sm">
                  <td colSpan={7} className="px-4 py-2 text-right">
                    Polímero (por única vez{p.cobraPolimero ? ", primera compra" : ""})
                  </td>
                  <td className="px-4 py-2 text-right font-semibold">{peso.format(polimero)}</td>
                </tr>
                <tr className="border-t border-line bg-tint">
                  <td colSpan={7} className="px-4 py-3 text-right font-semibold">Total completo (no incluye IVA)</td>
                  <td className="px-4 py-3 text-right text-lg font-bold text-brand">{peso.format(totalCompleto)}</td>
                </tr>
              </>
            )}
            {comision && (
              <tr className="border-t border-line text-sm">
                <td colSpan={7} className="px-4 py-2 text-right">
                  Comisión del vendedor · {comision.detalle} · {fraccionAPorcentaje(comision.porcentaje)} %{" "}
                  {comision.base > 0 ? `sobre lo facturado (${peso.format(comision.base)} sin IVA)` : "· se calcula sobre lo facturado: todavía no hay facturas"}
                </td>
                <td className="px-4 py-2 text-right font-semibold">{peso.format(comision.monto)}</td>
              </tr>
            )}
            {veComision && p.estado === "aceptado" && !cliente.canal && (
              <tr className="border-t border-line text-sm">
                <td colSpan={8} className="px-4 py-2 text-right">
                  Sin comisión calculada: el cliente no tiene cargado el canal por el que llegó.
                </td>
              </tr>
            )}
          </tfoot>
        </table>
      </div>

      {veOrdenes && ordenes.length > 0 && (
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

      {notasVenta.length > 0 && (
        <section className="rounded-btn border border-line p-4 text-sm">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground/70">Notas de venta</p>
          <ul className="flex flex-col gap-1">
            {notasVenta.map((nv) => (
              <li key={nv.id} className={nv.estado === "anulada" ? "text-foreground/60" : ""}>
                <Link href={`/notas-venta/${nv.id}`} className="font-semibold text-brand hover:underline">
                  NV {formatearNumeroNotaVenta(nv.puntoVenta, nv.numero)}
                </Link>{" "}
                · {nv.fecha.split("-").reverse().join("/")} · {peso.format(nv.total)}
                {nv.estado === "anulada" && <span className="ml-2 text-xs font-semibold text-danger">Anulada</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <SeguimientoPresupuesto presupuestoId={p.id} transiciones={transiciones} eventos={eventos} puedeEditar={puedeEditar} />

      <Historial
        entradas={historial.filter((h) => h.accion !== "estado" && h.accion !== "nota")}
        nota="Quién lo creó, editó, facturó o emitió la nota de venta. Los cambios de estado y las notas están en el seguimiento."
      />

      {borrador && (
        <PanelFacturacion
          presupuestoId={p.id}
          borrador={borrador}
          comprobantes={comprobantes}
          puntoVentaInicial={puntoVenta ?? 1}
          hoy={hoyIso()}
        />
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
        {puedeEditar && (ESTADOS_PRESUPUESTO_CON_NV as readonly string[]).includes(p.estado) && (
          <Link href={`/presupuestos/${p.id}/nota-venta`} className="btn btn-primary">
            <FileCheck size={18} aria-hidden="true" /> Nota de venta
          </Link>
        )}
        {puedeEditar && (
          <Link href={`/presupuestos/nuevo?duplicar=${p.id}`} className="btn btn-secondary">
            <Copy size={18} aria-hidden="true" /> Duplicar
          </Link>
        )}
        {puedeEditar && p.estado === "borrador" && (
          <Link href={`/presupuestos/${p.id}/editar`} className="btn btn-secondary">
            <Pencil size={18} aria-hidden="true" /> Editar
          </Link>
        )}
        <Link href="/presupuestos" className="ml-auto text-sm font-semibold text-brand hover:underline">
          ← Volver al listado
        </Link>
      </div>
    </div>
  );
}
