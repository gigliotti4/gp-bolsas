import Link from "next/link";
import { Suspense } from "react";
import { and, asc, count, eq, ilike, isNull, or } from "drizzle-orm";
import { AccionConPermiso, AppShell } from "@/components/AppShell";
import { BuscadorClientes } from "@/components/BuscadorClientes";
import { Resaltar } from "@/components/Resaltar";
import { db } from "@/db";
import { clientes, vendedores } from "@/db/schema";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { cambiarEstadoCliente } from "./actions";
import { Ban, Eye, Pencil, RotateCcw } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";

export default function ClientesPage({ searchParams }: PageProps<"/clientes">) {
  return (
    <AppShell
      active="/clientes"
      title="Clientes"
      action={<AccionConPermiso permiso="clientes.editar" href="/clientes/nuevo" label="Nuevo cliente" />}
    >
      <Suspense fallback={<p className="text-sm">Cargando clientes…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function Lista({ searchParams }: { searchParams: PageProps<"/clientes">["searchParams"] }) {
  const usuario = await requerirPermiso("clientes.ver");
  const puedeEditar = tienePermiso(usuario, "clientes.editar");
  // Sin "clientes.todos" solo ve los asignados a su vendedor vinculado (ninguno si no esta vinculado).
  const soloPropios = tienePermiso(usuario, "clientes.todos") ? undefined : eq(clientes.vendedorId, usuario.vendedorId ?? -1);
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const verInactivos = sp.inactivos === "1";

  const vendedorFiltro = typeof sp.vendedor === "string" ? sp.vendedor : "";
  const pagina = Math.max(1, Number(sp.pagina) || 1);
  const POR_PAGINA = 100;

  const patron = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
  const filtro = and(
    soloPropios,
    verInactivos ? undefined : eq(clientes.activo, true),
    vendedorFiltro === "ninguno"
      ? isNull(clientes.vendedorId)
      : Number.isInteger(Number(vendedorFiltro)) && vendedorFiltro !== ""
        ? eq(clientes.vendedorId, Number(vendedorFiltro))
        : undefined,
    q
      ? or(
          ilike(clientes.razonSocial, patron),
          ilike(clientes.nombreFantasia, patron),
          ilike(clientes.codigo, patron),
          ilike(clientes.cuit, patron),
          ilike(clientes.numeroDocumento, patron),
          ilike(clientes.contacto, patron),
          ilike(clientes.localidad, patron),
        )
      : undefined,
  );
  const [{ total }] = await db.select({ total: count() }).from(clientes).where(filtro);
  const filas = await db
    .select({ c: clientes, vendedor: vendedores.nombre })
    .from(clientes)
    .leftJoin(vendedores, eq(clientes.vendedorId, vendedores.id))
    .where(filtro)
    .orderBy(asc(clientes.razonSocial))
    .limit(POR_PAGINA)
    .offset((pagina - 1) * POR_PAGINA);
  const listaVendedores = await db
    .select({ id: vendedores.id, nombre: vendedores.nombre })
    .from(vendedores)
    .orderBy(asc(vendedores.nombre));
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const enlace = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (verInactivos) u.set("inactivos", "1");
    if (vendedorFiltro) u.set("vendedor", vendedorFiltro);
    if (p > 1) u.set("pagina", String(p));
    const t = u.toString();
    return t ? `/clientes?${t}` : "/clientes";
  };

  return (
    <>
      <BuscadorClientes q={q} vendedor={vendedorFiltro} inactivos={verInactivos} vendedores={listaVendedores} />

      {filas.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">
          {q ? "No hay clientes que coincidan con la búsqueda." : "Todavía no hay clientes cargados."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-btn border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Razón social</th>
                <th className="px-4 py-3">CUIT</th>
                <th className="px-4 py-3">IVA</th>
                <th className="px-4 py-3">Localidad</th>
                <th className="px-4 py-3">Teléfono</th>
                <th className="px-4 py-3">Vendedor</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filas.map(({ c, vendedor }) => (
                <tr key={c.id} className="border-t border-line">
                  <td className="px-4 py-3 font-semibold text-strong">
                    <Resaltar texto={c.razonSocial} q={q} />
                    {c.codigo && (
                      <span className="ml-2 text-xs font-normal text-foreground/60">
                        #<Resaltar texto={c.codigo} q={q} />
                      </span>
                    )}
                    {!c.activo && (
                      <span className="ml-2 rounded-btn bg-tint px-2 py-0.5 text-xs font-normal">
                        inactivo
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {c.cuit ? (
                      <Resaltar texto={formatearCuit(c.cuit)} q={q} />
                    ) : c.numeroDocumento ? (
                      <>
                        {c.tipoDocumento ?? "Doc"} <Resaltar texto={c.numeroDocumento} q={q} />
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3">{c.condicionIva ?? "—"}</td>
                  <td className="px-4 py-3">{c.localidad ? <Resaltar texto={c.localidad} q={q} /> : "—"}</td>
                  <td className="px-4 py-3">{c.telefono ?? "—"}</td>
                  <td className="px-4 py-3">{vendedor ?? "—"}</td>
                  <td className="px-4 py-2">
                    <div className="flex justify-end gap-1">
                      <BotonIcono href={`/clientes/${c.id}`} icono={puedeEditar ? Pencil : Eye} titulo={puedeEditar ? "Editar cliente" : "Ver cliente"} tono="brand" />
                      {puedeEditar && (
                      <form action={cambiarEstadoCliente}>
                        <input type="hidden" name="id" value={c.id} />
                        <input type="hidden" name="activo" value={String(!c.activo)} />
                        <BotonIcono
                          type="submit"
                          icono={c.activo ? Ban : RotateCcw}
                          titulo={c.activo ? "Desactivar cliente" : "Reactivar cliente"}
                          tono={c.activo ? "peligro" : "brand"}
                        />
                      </form>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > 0 && (
        <div className="mt-4 flex items-center gap-4 text-sm">
          <span>
            {total} cliente{total === 1 ? "" : "s"} · página {pagina} de {paginas}
          </span>
          {pagina > 1 && (
            <Link href={enlace(pagina - 1)} className="font-semibold text-brand hover:underline">
              ← Anterior
            </Link>
          )}
          {pagina < paginas && (
            <Link href={enlace(pagina + 1)} className="font-semibold text-brand hover:underline">
              Siguiente →
            </Link>
          )}
        </div>
      )}
    </>
  );
}
