import Link from "next/link";
import { Suspense } from "react";
import { and, desc, eq, ilike, sql } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { ESTADOS_PRESUPUESTO, clientes, presupuestoItems, presupuestos, usuarios } from "@/db/schema";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { facturadoPorPresupuesto } from "@/lib/comprobantes";
import { resumenDesdeFacturado } from "@/lib/facturacion";
import { ETIQUETA_ESTADO_PRESUPUESTO } from "@/lib/presupuesto-estados";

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
  const totalSql = sql<number>`coalesce(sum(${presupuestoItems.cantidad} * ${presupuestoItems.precio}), 0)`;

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
      total: totalSql,
    })
    .from(presupuestos)
    .innerJoin(clientes, eq(presupuestos.clienteId, clientes.id))
    .innerJoin(usuarios, eq(presupuestos.vendedorId, usuarios.id))
    .leftJoin(presupuestoItems, eq(presupuestoItems.presupuestoId, presupuestos.id))
    .where(
      and(
        propios,
        q ? ilike(clientes.razonSocial, patron) : undefined,
        estado ? eq(presupuestos.estado, estado as (typeof ESTADOS_PRESUPUESTO)[number]) : undefined,
      ),
    )
    .groupBy(presupuestos.id, clientes.razonSocial, usuarios.nombre)
    .orderBy(desc(presupuestos.id))
    .limit(200);
  const facturado = veFacturacion ? await facturadoPorPresupuesto(filas.filter((f) => f.estado === "aceptado").map((f) => f.id)) : new Map<number, number>();

  return (
    <>
      <form className="mb-4 flex flex-wrap items-center gap-3" action="/presupuestos">
        <input type="search" name="q" defaultValue={q} placeholder="Buscar por cliente" className="input max-w-xs" autoComplete="off" aria-label="Buscar presupuestos" />
        <select name="estado" defaultValue={estado} className="input max-w-[11rem]">
          <option value="">Todos los estados</option>
          {ESTADOS_PRESUPUESTO.map((s) => (
            <option key={s} value={s}>{ETIQUETA[s]}</option>
          ))}
        </select>
        <button type="submit" className="btn btn-secondary">Filtrar</button>
      </form>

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
                      {f.estado === "aceptado" ? resumenDesdeFacturado(Number(f.total), facturado.get(f.id) ?? 0).texto : ""}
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
