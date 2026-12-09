import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { Resaltar } from "@/components/Resaltar";
import { listarArticulos, listarCategorias } from "@/lib/articulos";
import { requerirPermiso } from "@/lib/auth";
import { coincide } from "@/lib/buscar-texto";

export default function ArticulosPage({ searchParams }: PageProps<"/articulos">) {
  return (
    <AppShell active="/articulos" title="Artículos (catálogo de iPN)" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando artículos…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const MAX = 300;

async function Lista({ searchParams }: { searchParams: PageProps<"/articulos">["searchParams"] }) {
  await requerirPermiso("articulos.ver");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const categoriaId = typeof sp.categoria === "string" && /^\d+$/.test(sp.categoria) ? Number(sp.categoria) : null;

  const [todos, categorias] = await Promise.all([listarArticulos(), listarCategorias()]);
  const filtrados = todos.filter(
    (a) => (categoriaId === null || a.categoriaId === categoriaId) && coincide([a.codigo, a.descripcion, a.cliente, a.categoria, a.marca], q),
  );
  const filas = filtrados.slice(0, MAX);

  return (
    <>
      <form className="mb-4 flex flex-wrap items-center gap-3" action="/articulos">
        <input name="q" defaultValue={q} placeholder="Buscar por código, descripción, cliente o categoría" className="input max-w-sm" />
        <select name="categoria" defaultValue={categoriaId ?? ""} className="input max-w-[14rem]">
          <option value="">Todas las categorías</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nombre}
            </option>
          ))}
        </select>
        <button type="submit" className="btn btn-secondary">
          Filtrar
        </button>
        {(q || categoriaId !== null) && (
          <Link href="/articulos" className="text-sm font-semibold text-brand hover:underline">
            Limpiar
          </Link>
        )}
        <span className="ml-auto text-xs text-foreground/70">
          {filtrados.length === todos.length ? `${todos.length} artículos` : `${filtrados.length} de ${todos.length} artículos`}
          {filtrados.length > MAX && ` · se muestran ${MAX}`}
        </span>
      </form>

      {todos.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">
          Todavía no se importó el catálogo. Exportá los artículos desde iPN (Exportación a Excel) y corré{" "}
          <code className="rounded-sm bg-tint px-1">scripts/importar-articulos-ipn.ts</code> con ese archivo.
        </p>
      ) : filas.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">No hay artículos con esos filtros.</p>
      ) : (
        <div className="overflow-x-auto rounded-btn border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Descripción</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Categoría</th>
                <th className="px-4 py-3 text-right">Precio lista</th>
                <th className="px-4 py-3 text-right">Ferva - Dema</th>
                <th className="px-4 py-3 text-right">Proveedores</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((a) => (
                <tr key={a.id} className="border-t border-line">
                  <td className="px-4 py-3 font-semibold text-strong">
                    <Resaltar texto={a.codigo} q={q} />
                  </td>
                  <td className="px-4 py-3">
                    <Resaltar texto={a.descripcion} q={q} />
                  </td>
                  <td className="px-4 py-3">
                    {a.clienteId !== null && a.cliente ? (
                      <Link href={`/clientes/${a.clienteId}`} className="font-semibold text-brand hover:underline">
                        <Resaltar texto={a.cliente} q={q} />
                      </Link>
                    ) : (
                      <span className="text-foreground/60">Sin vincular</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Resaltar texto={a.categoria ?? "—"} q={q} />
                  </td>
                  <td className="px-4 py-3 text-right">{a.precioLista !== null ? peso.format(a.precioLista) : "—"}</td>
                  <td className="px-4 py-3 text-right">{a.precioLista2 !== null ? peso.format(a.precioLista2) : "—"}</td>
                  <td className="px-4 py-3 text-right">{a.precioProveedores !== null ? peso.format(a.precioProveedores) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
