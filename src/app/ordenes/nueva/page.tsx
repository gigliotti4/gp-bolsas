import Link from "next/link";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, notasVenta, notasVentaItems } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { otDesdePresupuesto, otVacia } from "@/lib/ot/desde-presupuesto";
import { cargarOrigenPresupuesto } from "@/lib/ordenes";
import { presupuestoAlAlcance } from "@/lib/permisos";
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
  const usuario = await requerirPermiso("ordenes.editar");
  const sp = await searchParams;
  const itemId = typeof sp.presupuestoItem === "string" ? Number(sp.presupuestoItem) : NaN;
  const notaId = typeof sp.nota === "string" ? Number(sp.nota) : NaN;

  const [filas, origenCargado] = await Promise.all([
    db
      .select({ id: clientes.id, razonSocial: clientes.razonSocial,
        codigo: clientes.codigo,
        nombreFantasia: clientes.nombreFantasia, cuit: clientes.cuit })
      .from(clientes)
      .where(eq(clientes.activo, true))
      .orderBy(asc(clientes.razonSocial)),
    Number.isInteger(itemId) ? cargarOrigenPresupuesto(itemId) : Promise.resolve(null),
  ]);
  // Desde la nota de venta: la cantidad y el codigo son los de su renglon (la nota puede estar ajustada).
  const [deNota] =
    Number.isInteger(itemId) && Number.isInteger(notaId)
      ? await db
          .select({ cantidad: notasVentaItems.cantidad, unidad: notasVentaItems.unidad, codigo: notasVentaItems.codigo })
          .from(notasVentaItems)
          .innerJoin(notasVenta, eq(notasVentaItems.notaId, notasVenta.id))
          .where(and(eq(notasVentaItems.notaId, notaId), eq(notasVentaItems.presupuestoItemId, itemId), eq(notasVenta.estado, "emitida")))
          .limit(1)
      : [];
  // Solo se precarga desde un presupuesto que el usuario puede ver y que ya esta aceptado.
  const visible = origenCargado && presupuestoAlAlcance(usuario, origenCargado.presupuestoVendedorId) ? origenCargado : null;
  const origen = visible?.presupuestoEstado === "aceptado" ? visible : null;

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
      {Number.isInteger(itemId) && !visible && (
        <p className="mb-4 rounded-btn aviso-atencion px-4 py-3 text-sm">
          No se encontró el ítem de presupuesto indicado. Se arma la orden desde cero.
        </p>
      )}
      {visible && !origen && (
        <p className="mb-4 rounded-btn aviso-atencion px-4 py-3 text-sm">
          El presupuesto {visible.presupuestoNumero} todavía no está aceptado: la OT se genera desde un presupuesto
          aceptado. Se arma la orden desde cero, sin vínculo.
        </p>
      )}
      <EditorOrden
        clientes={filas.map((c) => ({ ...c, cuit: c.cuit ? formatearCuit(c.cuit) : null }))}
        inicial={
          origen
            ? otDesdePresupuesto(
                deNota
                  ? {
                      ...origen,
                      cantidad: deNota.unidad === origen.entrada.unidadVenta ? deNota.cantidad : origen.cantidad,
                      codigoInterno: deNota.codigo ?? origen.codigoInterno,
                    }
                  : origen,
                hoy,
              )
            : otVacia(hoy)
        }
        origen={origen ? { presupuestoNumero: origen.presupuestoNumero, orden: origen.orden } : undefined}
      />
    </>
  );
}
