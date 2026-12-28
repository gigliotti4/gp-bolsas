import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { BuscadorArticulos } from "@/components/BuscadorArticulos";
import { Resaltar } from "@/components/Resaltar";
import { CheckCheck } from "lucide-react";
import { BotonBorrar } from "@/components/BotonBorrar";
import { BotonCopiar } from "@/components/BotonCopiar";
import { BotonIcono } from "@/components/BotonIcono";
import { articulosPendientesIpn, listarArticulos, listarCategorias, type ArticuloPendienteIpn } from "@/lib/articulos";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { marcarCargadoEnIpn, quitarArticuloPendiente } from "./actions";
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
const POR_PAGINA = 100;

async function Lista({ searchParams }: { searchParams: PageProps<"/articulos">["searchParams"] }) {
  const usuario = await requerirPermiso("articulos.ver");
  const puedeMarcar = tienePermiso(usuario, "ordenes.editar") || tienePermiso(usuario, "presupuestos.editar") || tienePermiso(usuario, "facturacion");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const categoriaId = typeof sp.categoria === "string" && /^\d+$/.test(sp.categoria) ? Number(sp.categoria) : null;

  const [todos, categorias, pendientes] = await Promise.all([listarArticulos(), listarCategorias(), articulosPendientesIpn()]);
  const filtrados = todos.filter(
    (a) => (categoriaId === null || a.categoriaId === categoriaId) && coincide([a.codigo, a.descripcion, a.cliente, a.categoria, a.marca], q),
  );
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const pagina = Math.min(paginas, Math.max(1, Number(sp.pagina) || 1));
  const filas = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA);
  const enlace = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (categoriaId !== null) u.set("categoria", String(categoriaId));
    if (p > 1) u.set("pagina", String(p));
    const t = u.toString();
    return t ? `/articulos?${t}` : "/articulos";
  };

  const paginador = paginas > 1 && (
    <div className="flex items-center gap-4 text-sm">
      <span>
        Página {pagina} de {paginas}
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
  );

  return (
    <>
      {pendientes.length > 0 && <PendientesIpn pendientes={pendientes} puedeMarcar={puedeMarcar} />}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <BuscadorArticulos q={q} categoria={categoriaId !== null ? String(categoriaId) : ""} categorias={categorias} />
        <span className="ml-auto text-xs text-foreground/70">
          {filtrados.length === todos.length ? `${todos.length} artículos` : `${filtrados.length} de ${todos.length} artículos`}
          {filtrados.length > 0 &&
            ` · ${(pagina - 1) * POR_PAGINA + 1}–${(pagina - 1) * POR_PAGINA + filas.length}`}
        </span>
      </div>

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
      {paginador && <div className="mt-4">{paginador}</div>}
    </>
  );
}

const fechaCorta = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });

/** Codigos que genero el sistema (OT o nota de venta) y faltan en iPN: se copian de aca y se marcan. */
function PendientesIpn({ pendientes, puedeMarcar }: { pendientes: ArticuloPendienteIpn[]; puedeMarcar: boolean }) {
  return (
    <section id="para-ipn" className="mb-6 rounded-btn border border-line">
      <div className="aviso-atencion rounded-t-btn px-4 py-3 text-sm">
        <p className="font-semibold">
          {pendientes.length === 1 ? "1 código nuevo para dar de alta en iPN" : `${pendientes.length} códigos nuevos para dar de alta en iPN`}
        </p>
        <p>
          Los generó el sistema al guardar una OT o emitir una nota de venta. Cargalos en iPN con el mismo código y la misma
          descripción{puedeMarcar ? " y marcalos acá" : ""}. Al importar el catálogo de iPN, los que ya estén allá se marcan solos.
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-tint text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Descripción</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Origen</th>
              {puedeMarcar && <th className="px-4 py-3" aria-label="Acciones" />}
            </tr>
          </thead>
          <tbody>
            {pendientes.map((a) => (
              <tr key={a.id} className="border-t border-line align-top">
                <td className="whitespace-nowrap px-4 py-2 font-semibold text-strong">
                  {a.codigo} <BotonCopiar texto={a.codigo} titulo="Copiar el código" />
                </td>
                <td className="px-4 py-2">
                  <span className="inline-flex items-start gap-1">
                    <span className="pt-1.5">{a.descripcion}</span>
                    <BotonCopiar texto={a.descripcion} titulo="Copiar la descripción" />
                  </span>
                </td>
                <td className="px-4 py-2 pt-3.5">
                  {a.clienteId !== null && a.cliente ? (
                    <Link href={`/clientes/${a.clienteId}`} className="font-semibold text-brand hover:underline">
                      {a.cliente}
                    </Link>
                  ) : (
                    <span className="text-foreground/60">Sin vincular</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-2 pt-3.5">
                  {a.ot ? (
                    <Link href={`/ordenes/${a.ot.id}`} className="font-semibold text-brand hover:underline">
                      OT {a.ot.numero}
                    </Link>
                  ) : a.enUso ? (
                    "Presupuesto o nota de venta"
                  ) : (
                    <span className="text-foreground/60">Ya no lo usa nadie</span>
                  )}
                  <span className="block text-xs text-foreground/70">{fechaCorta.format(a.creadoEn)}</span>
                </td>
                {puedeMarcar && (
                  <td className="whitespace-nowrap px-4 py-2 text-right">
                    <form action={marcarCargadoEnIpn} className="inline">
                      <input type="hidden" name="id" value={a.id} />
                      <BotonIcono type="submit" icono={CheckCheck} tono="brand" titulo="Ya está cargado en iPN" />
                    </form>
                    {!a.enUso && <BotonBorrar action={quitarArticuloPendiente} id={a.id} titulo="Quitar: no lo usa ninguna OT, presupuesto ni nota de venta" />}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
