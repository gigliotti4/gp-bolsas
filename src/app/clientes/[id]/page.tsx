import { notFound } from "next/navigation";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, vendedores } from "@/db/schema";
import { articulosDeCliente } from "@/lib/articulos";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { clienteAlAlcance } from "@/lib/permisos";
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
  const [vs, articulos] = await Promise.all([
    db
      .select({ id: vendedores.id, nombre: vendedores.nombre, activo: vendedores.activo })
      .from(vendedores)
      .orderBy(asc(vendedores.nombre)),
    articulosDeCliente(n),
  ]);
  return (
    <>
      <ClienteForm cliente={cliente} vendedores={vs} soloLectura={soloLectura} />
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
