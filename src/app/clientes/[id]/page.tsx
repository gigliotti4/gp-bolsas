import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, vendedores } from "@/db/schema";
import { articulosDeCliente } from "@/lib/articulos";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { fechaCorta } from "@/lib/ot/formato";
import { clienteAlAlcance } from "@/lib/permisos";
import { formatoComprobante } from "@/lib/ventas-ipn";
import { ventasDeCliente } from "@/lib/ventas-ipn-datos";
import { ClienteForm } from "../ClienteForm";

export default function EditarClientePage({ params }: PageProps<"/clientes/[id]">) {
  return (
    <AppShell active="/clientes" title="Cliente" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ params }: { params: PageProps<"/clientes/[id]">["params"] }) {
  const usuario = await requerirPermiso("clientes.ver");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const [cliente] = await db.select().from(clientes).where(eq(clientes.id, n)).limit(1);
  if (!cliente) notFound();
  if (!clienteAlAlcance(usuario, cliente.vendedorId)) notFound();
  const soloLectura = !tienePermiso(usuario, "clientes.editar");
  const [vs, articulos, ventas] = await Promise.all([
    db
      .select({ id: vendedores.id, nombre: vendedores.nombre, activo: vendedores.activo })
      .from(vendedores)
      .orderBy(asc(vendedores.nombre)),
    articulosDeCliente(n),
    tienePermiso(usuario, "ventas") ? ventasDeCliente(n) : null,
  ]);
  return (
    <>
      <ClienteForm cliente={cliente} vendedores={vs} soloLectura={soloLectura} vendedorFijo={!tienePermiso(usuario, "clientes.vendedor")} />
      {ventas && ventas.resumen.cantidad > 0 && (
        <section className="mt-6 max-w-5xl rounded-btn border border-line p-4">
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">
              Ventas en iPN ({ventas.resumen.cantidad} comprobantes · neto {peso.format(ventas.resumen.neto)})
            </p>
            <Link href={`/ventas?cliente=${n}`} className="text-sm font-semibold text-brand hover:underline">
              Ver todas
            </Link>
          </div>
          <ul className="divide-y divide-line text-sm">
            {ventas.filas.map((v) => (
              <li key={v.id} className="flex flex-wrap items-baseline justify-between gap-2 py-1">
                <span>
                  {fechaCorta(v.fecha)} ·{" "}
                  <Link href={`/ventas/${v.id}`} className="font-semibold text-brand hover:underline">
                    {v.tipo} {formatoComprobante(v.puntoVenta, v.numero)}
                  </Link>
                  {v.vendedor && <span className="ml-2 text-xs text-foreground/70">{v.vendedor}</span>}
                </span>
                <span className={`text-xs ${v.neto < 0 ? "text-danger" : ""}`}>{peso.format(v.neto)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {articulos.length > 0 && (
        <section className="mt-6 max-w-5xl rounded-btn border border-line p-4">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground/70">Artículos en iPN ({articulos.length})</p>
          <ul className="divide-y divide-line text-sm">
            {articulos.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-2 py-1">
                <span>
                  <span className="font-semibold text-strong">{a.codigo}</span> · {a.descripcion}
                  {a.categoria && <span className="ml-2 text-xs text-foreground/70">{a.categoria}</span>}
                </span>
                {a.precioLista !== null && <span className="text-xs">{peso.format(a.precioLista)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
