import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { articulosParaEditor } from "@/lib/articulos";
import { requerirOficina } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { aContextoPublico, contextoCotizacion } from "@/lib/parametros";
import { cargarPresupuesto } from "@/lib/presupuestos";
import { aInicialEditor } from "../../inicial-editor";
import { EditorPresupuesto } from "../../nuevo/EditorPresupuesto";

export default function EditarPresupuestoPage({ params }: PageProps<"/presupuestos/[id]/editar">) {
  return (
    <AppShell active="/presupuestos" title="Editar presupuesto" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ params }: { params: PageProps<"/presupuestos/[id]/editar">["params"] }) {
  await requerirOficina();
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();

  const pres = await cargarPresupuesto(n);
  if (!pres) notFound();
  // Solo los borradores se editan; los demas se duplican.
  if (pres.p.estado !== "borrador") redirect(`/presupuestos/${n}`);

  const [ctx, filas, articulos] = await Promise.all([
    contextoCotizacion(),
    db
      .select({
        id: clientes.id,
        razonSocial: clientes.razonSocial,
        codigo: clientes.codigo,
        nombreFantasia: clientes.nombreFantasia,
        cuit: clientes.cuit,
        condicionIva: clientes.condicionIva,
      })
      .from(clientes)
      .where(eq(clientes.activo, true))
      .orderBy(asc(clientes.razonSocial)),
    articulosParaEditor(),
  ]);

  return (
    <>
      <p className="mb-4 rounded-btn bg-tint px-4 py-3 text-sm">
        Editando <strong>{pres.p.numero}</strong>. Al guardar se recalcula con el dólar y los parámetros de hoy.
      </p>
      <EditorPresupuesto
        articulos={articulos}
        clientes={filas.map((c) => ({ ...c, cuit: c.cuit ? formatearCuit(c.cuit) : null }))}
        contexto={aContextoPublico(ctx)}
        inicial={aInicialEditor(pres, true)}
      />
    </>
  );
}
