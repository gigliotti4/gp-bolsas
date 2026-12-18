import Link from "next/link";
import { Suspense } from "react";
import { and, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { ESTADOS_PRESUPUESTO, clientes, ordenesTrabajo, presupuestos, usuarios } from "@/db/schema";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { facturadoPorPresupuesto, totalCompletoSql } from "@/lib/comprobantes";
import { produccionTerminada, resumenDesdeFacturado } from "@/lib/facturacion";
import { totalesNvPorPresupuesto } from "@/lib/notas-venta";
import { pedidosWebNuevos } from "@/lib/pedidos-web";
import { ETIQUETA_ESTADO_PRESUPUESTO } from "@/lib/presupuesto-estados";
import { BuscadorPresupuestos } from "./BuscadorPresupuestos";

export default function PresupuestosPage({ searchParams }: PageProps<"/presupuestos">) {
  return (
    <AppShell active="/presupuestos" title="Presupuestos">
      <Suspense fallback={<p className="text-sm">Cargando presupuestos…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });
const ETIQUETA = ETIQUETA_ESTADO_PRESUPUESTO;

async function Lista({ searchParams }: { searchParams: PageProps<"/presupuestos">["searchParams"] }) {
  const usuario = await requerirPermiso("presupuestos.ver");
  const veFacturacion = tienePermiso(usuario, "facturacion");
  // Sin "presupuestos.todos" solo ve los que hizo el mismo.
  const propios = tienePermiso(usuario, "presupuestos.todos") ? undefined : eq(presupuestos.vendedorId, usuario.id);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const estado = typeof sp.estado === "string" && (ESTADOS_PRESUPUESTO as readonly string[]).includes(sp.estado) ? sp.estado : "";

  const patron = `%${q.replace(/[%_\\]/g, "\\$&")}%`;

  const filas = await db
    .select({
      id: presupuestos.id,
      numero: presupuestos.numero,
      creadoEn: presupuestos.creadoEn,
      estado: presupuestos.estado,
      estadoEn: presupuestos.estadoEn,
      condicion: presupuestos.condicion,
      cliente: clientes.razonSocial,
      vendedor: usuarios.nombre,
      // Total completo (polimero incluido), igual que el detalle.
      total: totalCompletoSql,
    })
    .from(presupuestos)
    .innerJoin(clientes, eq(presupuestos.clienteId, clientes.id))
    .innerJoin(usuarios, eq(presupuestos.vendedorId, usuarios.id))
    .where(
      and(
        propios,
        q ? or(ilike(clientes.razonSocial, patron), ilike(presupuestos.numero, patron), ilike(usuarios.nombre, patron)) : undefined,
        estado ? eq(presupuestos.estado, estado as (typeof ESTADOS_PRESUPUESTO)[number]) : undefined,
      ),
    )
    .orderBy(desc(presupuestos.id))
    .limit(200);
  const aceptados = veFacturacion ? filas.filter((f) => f.estado === "aceptado").map((f) => f.id) : [];
  // Con nota de venta emitida se factura el total de la nota (puede estar ajustada a lo entregado).
  const [facturado, totalesNv, ots, nuevosWeb] = await Promise.all([
    facturadoPorPresupuesto(aceptados),
    totalesNvPorPresupuesto(aceptados),
    aceptados.length > 0
      ? db
          .select({ presupuestoId: ordenesTrabajo.presupuestoId, estado: ordenesTrabajo.estado })
          .from(ordenesTrabajo)
          .where(inArray(ordenesTrabajo.presupuestoId, aceptados))
      : Promise.resolve([]),
    pedidosWebNuevos(),
  ]);
  // Al terminar la produccion (todas sus OT terminadas) se factura.
  const listo = (id: number) => produccionTerminada(ots.filter((o) => o.presupuestoId === id).map((o) => o.estado));

  return (
    <>
      <Link
        href="/presupuestos/web"
        className={`mb-4 flex items-center justify-between rounded-btn border px-4 py-3 text-sm hover:underline ${
          nuevosWeb > 0 ? "border-brand bg-tint font-semibold text-brand" : "border-line"
        }`}
      >
        <span>
          Pedidos del cotizador web
          {nuevosWeb > 0 ? `: ${nuevosWeb} ${nuevosWeb === 1 ? "nuevo sin atender" : "nuevos sin atender"}` : ""}
        </span>
        <span aria-hidden>→</span>
      </Link>
      <BuscadorPresupuestos
        key={estado}
        q={q}
        estado={estado}
        estados={ESTADOS_PRESUPUESTO.map((s) => ({ valor: s, etiqueta: ETIQUETA[s] }))}
      />

      {filas.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">
          {q || estado ? "No hay presupuestos con esos filtros." : "Todavía no hay presupuestos. Creá el primero con + Nuevo presupuesto."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-btn border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Número</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Vendedor</th>
                <th className="px-4 py-3">Condición</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Total (s/IVA)</th>
                {veFacturacion && <th className="px-4 py-3">Facturación</th>}
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id} className="border-t border-line">
                  <td className="px-4 py-3">
                    <Link href={`/presupuestos/${f.id}`} className="font-semibold text-brand hover:underline">{f.numero}</Link>
                  </td>
                  <td className="px-4 py-3">{fecha.format(f.creadoEn)}</td>
                  <td className="px-4 py-3 font-semibold text-strong">{f.cliente}</td>
                  <td className="px-4 py-3">{f.vendedor}</td>
                  <td className="px-4 py-3">{f.condicion}</td>
                  <td className="px-4 py-3">
                    {ETIQUETA[f.estado]}
                    {f.estado !== "borrador" && <span className="block text-xs text-foreground/70">{fecha.format(f.estadoEn)}</span>}
                  </td>
                  <td className="px-4 py-3 text-right">{peso.format(Number(f.total))}</td>
                  {veFacturacion && (
                    <td className="px-4 py-3 text-xs">
                      {f.estado === "aceptado" &&
                        (() => {
                          const r = resumenDesdeFacturado(totalesNv.get(f.id) ?? Number(f.total), facturado.get(f.id) ?? 0);
                          const aviso = listo(f.id) && (r.estado === "sin_facturar" || r.estado === "parcial");
                          return (
                            <>
                              {aviso && <span className="block font-semibold text-brand">Listo para facturar</span>}
                              {r.texto}
                            </>
                          );
                        })()}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
