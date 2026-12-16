import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { and, asc, eq, or } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { articulosParaEditor, codigosUsadosEnPresupuestos } from "@/lib/articulos";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { aContextoPublico, contextoCotizacion } from "@/lib/parametros";
import { cargarPresupuesto, clientesConCompras } from "@/lib/presupuestos";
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
  const usuario = await requerirPermiso("presupuestos.editar");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();

  const pres = await cargarPresupuesto(n);
  if (!pres) notFound();
  if (!tienePermiso(usuario, "presupuestos.todos") && pres.p.vendedorId !== usuario.id) notFound();
  // Sin "clientes.todos" solo elige entre sus clientes (y el que ya tiene el presupuesto).
  const clientesVisibles = tienePermiso(usuario, "clientes.todos")
    ? undefined
    : or(eq(clientes.vendedorId, usuario.vendedorId ?? -1), eq(clientes.id, pres.p.clienteId));
  // Solo los borradores se editan; los demas se duplican.
  if (pres.p.estado !== "borrador") redirect(`/presupuestos/${n}`);

  const [ctx, filas, articulos, codigosUsados, conCompras] = await Promise.all([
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
      .where(and(eq(clientes.activo, true), clientesVisibles))
      .orderBy(asc(clientes.razonSocial)),
    articulosParaEditor(),
    codigosUsadosEnPresupuestos(),
    clientesConCompras(),
  ]);

  return (
    <>
      <p className="mb-4 rounded-btn bg-tint px-4 py-3 text-sm">
        Editando <strong>{pres.p.numero}</strong>. Al guardar se recalcula con el dólar y los parámetros de hoy.
      </p>
      <EditorPresupuesto
        articulos={articulos}
        codigosUsados={codigosUsados}
        clientesConCompras={conCompras}
        clientes={filas.map((c) => ({ ...c, cuit: c.cuit ? formatearCuit(c.cuit) : null }))}
        contexto={aContextoPublico(ctx)}
        inicial={aInicialEditor(pres, true)}
        puedeCrearCliente={tienePermiso(usuario, "clientes.editar")}
      />
    </>
  );
}
