import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { asc, eq, or } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { codigosParaOt } from "@/lib/articulos";
import { formatearCuit } from "@/lib/cuit";
import { ESTADOS_OT_EDITABLES } from "@/lib/ot/opciones";
import { cargarOrden } from "@/lib/ordenes";
import { EditorOrden } from "../../EditorOrden";
import { aInicialOrden } from "../../inicial-editor";

export default function EditarOrdenPage({ params }: PageProps<"/ordenes/[id]/editar">) {
  return (
    <AppShell active="/ordenes" title="Editar orden de trabajo" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ params }: { params: PageProps<"/ordenes/[id]/editar">["params"] }) {
  await requerirPermiso("ordenes.editar");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();

  const orden = await cargarOrden(n);
  if (!orden) notFound();
  if (!ESTADOS_OT_EDITABLES.includes(orden.o.estado)) redirect(`/ordenes/${n}`);

  const codigos = await codigosParaOt();
  const filas = await db
    .select({ id: clientes.id, razonSocial: clientes.razonSocial,
        codigo: clientes.codigo,
        nombreFantasia: clientes.nombreFantasia, cuit: clientes.cuit })
    .from(clientes)
    // El cliente actual se lista aunque se haya desactivado, para poder editar la OT sin cambiarlo.
    .where(or(eq(clientes.activo, true), eq(clientes.id, orden.o.clienteId)))
    .orderBy(asc(clientes.razonSocial));

  return (
    <>
      <p className="mb-4 rounded-btn bg-tint px-4 py-3 text-sm">
        Editando la OT <strong>{orden.o.numero}</strong>. Los cálculos se rehacen al guardar.
      </p>
      <EditorOrden
        clientes={filas.map((c) => ({ ...c, cuit: c.cuit ? formatearCuit(c.cuit) : null }))}
        codigos={codigos}
        inicial={aInicialOrden(orden)}
        ordenId={orden.o.id}
      />
    </>
  );
}
