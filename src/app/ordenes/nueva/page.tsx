import Link from "next/link";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { requerirAdmin } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { otDesdePresupuesto, otVacia } from "@/lib/ot/desde-presupuesto";
import { cargarOrigenPresupuesto } from "@/lib/ordenes";
import { EditorOrden } from "../EditorOrden";

export default function NuevaOrdenPage({ searchParams }: PageProps<"/ordenes/nueva">) {
  return (
    <AppShell active="/ordenes" title="Nueva orden de trabajo" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/ordenes/nueva">["searchParams"] }) {
  await requerirAdmin();
  const sp = await searchParams;
  const itemId = typeof sp.presupuestoItem === "string" ? Number(sp.presupuestoItem) : NaN;

  const [filas, origen] = await Promise.all([
    db
      .select({ id: clientes.id, razonSocial: clientes.razonSocial,
        codigo: clientes.codigo,
        nombreFantasia: clientes.nombreFantasia, cuit: clientes.cuit })
      .from(clientes)
      .where(eq(clientes.activo, true))
      .orderBy(asc(clientes.razonSocial)),
    Number.isInteger(itemId) ? cargarOrigenPresupuesto(itemId) : Promise.resolve(null),
  ]);

  if (filas.length === 0) {
    return (
      <p className="rounded-btn border border-line p-6 text-sm">
        Para crear una orden primero hay que cargar un cliente.{" "}
        <Link href="/clientes/nuevo" className="font-semibold text-brand hover:underline">
          Crear cliente
        </Link>
      </p>
    );
  }

  const hoy = new Date();
  return (
    <>
      {Number.isInteger(itemId) && !origen && (
        <p className="mb-4 rounded-btn bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No se encontró el ítem de presupuesto indicado. Se arma la orden desde cero.
        </p>
      )}
      {origen && origen.presupuestoEstado !== "aceptado" && (
        <p className="mb-4 rounded-btn bg-amber-50 px-4 py-3 text-sm text-amber-900">
          El presupuesto {origen.presupuestoNumero} todavía no está aceptado.
        </p>
      )}
      <EditorOrden
        clientes={filas.map((c) => ({ ...c, cuit: c.cuit ? formatearCuit(c.cuit) : null }))}
        inicial={origen ? otDesdePresupuesto(origen, hoy) : otVacia(hoy)}
        origen={origen ? { presupuestoNumero: origen.presupuestoNumero, orden: origen.orden } : undefined}
      />
    </>
  );
}
