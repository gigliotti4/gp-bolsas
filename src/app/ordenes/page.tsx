import Link from "next/link";
import { Suspense } from "react";
import { and, desc, eq, ilike, like, or } from "drizzle-orm";
import { AccionConPermiso, AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, ordenesTrabajo } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { resumenAvance } from "@/lib/ot/etapas";
import { fechaCorta } from "@/lib/ot/formato";
import { ESTADOS_OT, ETIQUETA_ESTADO_OT, type EstadoOt } from "@/lib/ot/opciones";
import { etapasDeOrdenes } from "@/lib/produccion";
import { remitosPorOrden } from "@/lib/comprobantes";
import { resumenRemitos } from "@/lib/facturacion";
import { Printer, TriangleAlert } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";

export default function OrdenesPage({ searchParams }: PageProps<"/ordenes">) {
  return (
    <AppShell
      active="/ordenes"
      title="Órdenes de trabajo"
      action={<AccionConPermiso permiso="ordenes.editar" href="/ordenes/nueva" label="Nueva OT" />}
    >
      <Suspense fallback={<p className="text-sm">Cargando órdenes…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });
const kg = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

async function Lista({ searchParams }: { searchParams: PageProps<"/ordenes">["searchParams"] }) {
  await requerirPermiso("ordenes.ver");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const estado =
    typeof sp.estado === "string" && (ESTADOS_OT as readonly string[]).includes(sp.estado) ? (sp.estado as EstadoOt) : "";
  const mes = typeof sp.mes === "string" && /^\d{4}-\d{2}$/.test(sp.mes) ? sp.mes : "";

  const patron = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const filas = await db
    .select({
      id: ordenesTrabajo.id,
      numero: ordenesTrabajo.numero,
      creadoEn: ordenesTrabajo.creadoEn,
      estado: ordenesTrabajo.estado,
      trabajo: ordenesTrabajo.trabajo,
      codigoInterno: ordenesTrabajo.codigoInterno,
      fechaEntrega: ordenesTrabajo.fechaEntrega,
      calculo: ordenesTrabajo.calculo,
      cliente: clientes.razonSocial,
    })
    .from(ordenesTrabajo)
    .innerJoin(clientes, eq(ordenesTrabajo.clienteId, clientes.id))
    .where(
      and(
        q
          ? or(
              ilike(clientes.razonSocial, patron),
              ilike(ordenesTrabajo.numero, patron),
              ilike(ordenesTrabajo.trabajo, patron),
              ilike(ordenesTrabajo.codigoInterno, patron),
            )
          : undefined,
        estado ? eq(ordenesTrabajo.estado, estado) : undefined,
        mes ? like(ordenesTrabajo.numero, `${mes}-%`) : undefined,
      ),
    )
    .orderBy(desc(ordenesTrabajo.id))
    .limit(200);

  const hayFiltros = Boolean(q || estado || mes);
  const ids = filas.map((f) => f.id);
  const [etapasPorOrden, remitosPor] = await Promise.all([etapasDeOrdenes(ids), remitosPorOrden(ids)]);

  return (
    <>
      <form className="mb-4 flex flex-wrap items-center gap-3" action="/ordenes">
        <input type="search" name="q" defaultValue={q} placeholder="Buscar por cliente, número, trabajo o código" className="input max-w-xs" autoComplete="off" aria-label="Buscar órdenes de trabajo" />
        <select name="estado" defaultValue={estado} className="input max-w-[11rem]">
          <option value="">Todos los estados</option>
          {ESTADOS_OT.map((s) => (
            <option key={s} value={s}>
              {ETIQUETA_ESTADO_OT[s]}
            </option>
          ))}
        </select>
        <input type="month" name="mes" defaultValue={mes} className="input max-w-[11rem]" />
        <button type="submit" className="btn btn-secondary">
          Filtrar
        </button>
        {hayFiltros && (
          <Link href="/ordenes" className="text-sm font-semibold text-brand hover:underline">
            Limpiar
          </Link>
        )}
      </form>

      {filas.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">
          {hayFiltros ? "No hay órdenes con esos filtros." : "Todavía no hay órdenes de trabajo. Creá la primera con + Nueva OT."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-btn border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Número</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Trabajo</th>
                <th className="px-4 py-3">Cód. int.</th>
                <th className="px-4 py-3 text-right">Kg aprox.</th>
                <th className="px-4 py-3">Entrega</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Producción</th>
                <th className="px-4 py-3">Entregado</th>
                <th className="px-4 py-3">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const etapas = etapasPorOrden.get(f.id) ?? [];
                const problema = etapas.some((e) => e.problema);
                return (
                <tr key={f.id} className={`border-t border-line ${problema ? "aviso-atencion" : ""}`}>
                  <td className="px-4 py-3">
                    <Link href={`/ordenes/${f.id}`} className="font-semibold text-brand hover:underline">
                      {f.numero}
                    </Link>
                  </td>
                  <td className="px-4 py-3">{fecha.format(f.creadoEn)}</td>
                  <td className="px-4 py-3 font-semibold text-strong">{f.cliente}</td>
                  <td className="px-4 py-3">{f.trabajo}</td>
                  <td className="px-4 py-3">{f.codigoInterno ?? "—"}</td>
                  <td className="px-4 py-3 text-right">{kg.format(f.calculo.kgTotal)}</td>
                  <td className="px-4 py-3">{fechaCorta(f.fechaEntrega)}</td>
                  <td className="px-4 py-3">{ETIQUETA_ESTADO_OT[f.estado]}</td>
                  <td className="px-4 py-3">
                    {problema && (
                      <TriangleAlert size={16} className="mr-1 inline-block align-[-3px] text-danger" aria-label="Problema avisado" />
                    )}
                    {etapas.length > 0 ? resumenAvance(etapas) : "—"}
                  </td>
                  <td className="px-4 py-3 text-xs">{resumenRemitos(remitosPor.get(f.id) ?? [])}</td>
                  <td className="px-2 py-1 text-right">
                    <BotonIcono href={`/ordenes/${f.id}/pdf`} target="_blank" icono={Printer} titulo={`Imprimir OT ${f.numero} (PDF)`} tono="brand" />
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
