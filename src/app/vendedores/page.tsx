import Link from "next/link";
import { Suspense } from "react";
import { and, asc, count, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, vendedores } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { cambiarEstadoVendedor } from "./actions";
import { ComisionesForm, EditarVendedorForm, NuevoVendedorForm } from "./VendedorForms";
import { reglasComisionVigentes } from "@/lib/comisiones-datos";
import { Ban, RotateCcw } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";

export default function VendedoresPage() {
  return (
    <AppShell active="/vendedores" title="Vendedores y comisiones" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando vendedores…</p>}>
        <Contenido />
      </Suspense>
    </AppShell>
  );
}

async function Contenido() {
  await requerirPermiso("vendedores");
  const [filas, reglas] = await Promise.all([
    db
      .select({ v: vendedores, clientes: count(clientes.id) })
      .from(vendedores)
      .leftJoin(clientes, and(eq(clientes.vendedorId, vendedores.id), eq(clientes.activo, true)))
      .groupBy(vendedores.id)
      .orderBy(asc(vendedores.nombre)),
    reglasComisionVigentes(),
  ]);

  return (
    <div className="flex flex-col gap-10">
      <section>
        <h2 className="mb-3 text-lg">Vendedores</h2>
        {filas.length === 0 ? (
          <p className="rounded-btn border border-line p-6 text-sm">Todavía no hay vendedores.</p>
        ) : (
          <div className="overflow-x-auto rounded-btn border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-tint text-xs uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3">Nombre</th>
                  <th className="px-4 py-3">Clientes activos</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filas.map(({ v, clientes: n }) => (
                  <tr key={v.id} className="border-t border-line align-top">
                    <td className="px-4 py-3">
                      <EditarVendedorForm id={v.id} nombre={v.nombre} />
                    </td>
                    <td className="px-4 py-3">
                      <Link href={`/clientes?vendedor=${v.id}`} className="font-semibold text-brand hover:underline">
                        {n}
                      </Link>
                    </td>
                    <td className="px-4 py-3">{v.activo ? "Activo" : "Inactivo"}</td>
                    <td className="px-4 py-3">
                      <form action={cambiarEstadoVendedor}>
                        <input type="hidden" name="id" value={v.id} />
                        <input type="hidden" name="activo" value={String(!v.activo)} />
                        <BotonIcono
                          type="submit"
                          icono={v.activo ? Ban : RotateCcw}
                          titulo={v.activo ? "Desactivar vendedor" : "Reactivar vendedor"}
                          tono={v.activo ? "peligro" : "brand"}
                        />
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg">Agregar vendedor</h2>
        <NuevoVendedorForm />
      </section>

      <section>
        <h2 className="mb-1 text-lg">Comisiones por canal</h2>
        <p className="mb-3 max-w-3xl text-sm">
          La comisión no depende del vendedor sino del canal por el que llegó el cliente (se carga en la ficha del
          cliente). Cuenta como primera compra el primer presupuesto aceptado del cliente, siempre que no tenga ventas
          registradas en el sistema anterior; las demás son compras siguientes. El importe aparece en cada presupuesto
          aceptado.
        </p>
        <ComisionesForm reglas={reglas} />
      </section>
    </div>
  );
}
