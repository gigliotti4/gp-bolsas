import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { articulosParaEditor, codigosUsadosEnPresupuestos } from "@/lib/articulos";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { aContextoPublico, contextoCotizacion } from "@/lib/parametros";
import { presupuestoAlAlcance } from "@/lib/permisos";
import { cargarPresupuesto, clientesConCompras } from "@/lib/presupuestos";
import { aInicialEditor } from "../inicial-editor";
import { EditorPresupuesto } from "./EditorPresupuesto";

export default function NuevoPresupuestoPage({ searchParams }: PageProps<"/presupuestos/nuevo">) {
  return (
    <AppShell active="/presupuestos" title="Nuevo presupuesto" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando cotizador…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/presupuestos/nuevo">["searchParams"] }) {
  const usuario = await requerirPermiso("presupuestos.editar");
  // Sin "clientes.todos" solo cotiza a sus clientes.
  const clientesVisibles = tienePermiso(usuario, "clientes.todos") ? undefined : eq(clientes.vendedorId, usuario.vendedorId ?? -1);
  const sp = await searchParams;
  const idDuplicar = typeof sp.duplicar === "string" ? Number(sp.duplicar) : NaN;

  const [ctx, filas, origen, articulos, codigosUsados, conCompras] = await Promise.all([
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
    Number.isInteger(idDuplicar) ? cargarPresupuesto(idDuplicar) : Promise.resolve(null),
    articulosParaEditor(),
    codigosUsadosEnPresupuestos(),
    clientesConCompras(),
  ]);

  // Solo se duplica un presupuesto que el usuario puede ver.
  if (origen && !presupuestoAlAlcance(usuario, origen.p.vendedorId)) notFound();

  const puedeCrearCliente = tienePermiso(usuario, "clientes.editar");
  if (filas.length === 0 && !puedeCrearCliente) {
    return (
      <p className="rounded-btn border border-line p-6 text-sm">
        Para cotizar primero hay que cargar un cliente.{" "}
        <Link href="/clientes/nuevo" className="font-semibold text-brand hover:underline">
          Crear cliente
        </Link>
      </p>
    );
  }

  return (
    <>
      {origen && (
        <p className="mb-4 rounded-btn bg-tint px-4 py-3 text-sm">
          Duplicando el presupuesto <strong>{origen.p.numero}</strong>. Los precios se recalcularon con el dólar y los
          parámetros de hoy.
        </p>
      )}
      <EditorPresupuesto
        articulos={articulos}
        codigosUsados={codigosUsados}
        clientesConCompras={conCompras}
        clientes={filas.map((c) => ({ ...c, cuit: c.cuit ? formatearCuit(c.cuit) : null }))}
        contexto={aContextoPublico(ctx)}
        inicial={origen ? aInicialEditor(origen, false) : undefined}
        puedeCrearCliente={puedeCrearCliente}
      />
    </>
  );
}
