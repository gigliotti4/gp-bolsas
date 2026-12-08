import Link from "next/link";
import { Suspense } from "react";
import { and, asc, count, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, vendedores } from "@/db/schema";
import { requerirAdmin } from "@/lib/auth";
import { cambiarEstadoVendedor } from "./actions";
import { EditarVendedorForm, NuevoVendedorForm } from "./VendedorForms";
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
  await requerirAdmin();
  const filas = await db
    .select({ v: vendedores, clientes: count(clientes.id) })
    .from(vendedores)
    .leftJoin(clientes, and(eq(clientes.vendedorId, vendedores.id), eq(clientes.activo, true)))
    .groupBy(vendedores.id)
    .orderBy(asc(vendedores.nombre));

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
                  <th className="px-4 py-3">Nombre y comisión</th>
                  <th className="px-4 py-3">Clientes activos</th>
                  <th className="px-4 py-3">Estado</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filas.map(({ v, clientes: n }) => (
                  <tr key={v.id} className="border-t border-line align-top">
                    <td className="px-4 py-3">
                      <EditarVendedorForm id={v.id} nombre={v.nombre} comision={v.comision} />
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
    </div>
  );
}
