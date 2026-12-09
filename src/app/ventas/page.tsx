import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { BuscadorVentas } from "@/components/BuscadorVentas";
import { Resaltar } from "@/components/Resaltar";
import { requerirPermiso } from "@/lib/auth";
import { fechaCorta } from "@/lib/ot/formato";
import { formatoComprobante, mesValido, NOMBRE_TIPO_IPN, type CuentaIpn } from "@/lib/ventas-ipn";
import { listarVentasIpn, tiposDeVentaIpn, type FiltrosVentas } from "@/lib/ventas-ipn-datos";

export default function VentasPage({ searchParams }: PageProps<"/ventas">) {
  return (
    <AppShell active="/ventas" title="Ventas (historial de iPN)" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando ventas…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const POR_PAGINA = 100;

async function Lista({ searchParams }: { searchParams: PageProps<"/ventas">["searchParams"] }) {
  await requerirPermiso("facturacion");
  const sp = await searchParams;
  const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const filtros: FiltrosVentas = {
    q: texto(sp.q),
    tipo: texto(sp.tipo) || null,
    desde: mesValido(sp.desde),
    hasta: mesValido(sp.hasta),
    cuenta: sp.cuenta === "A" || sp.cuenta === "B" ? (sp.cuenta as CuentaIpn) : null,
    clienteId: typeof sp.cliente === "string" && /^\d+$/.test(sp.cliente) ? Number(sp.cliente) : null,
  };
  const pagina = Math.max(1, Number(sp.pagina) || 1);

  const [{ filas, resumen }, tipos] = await Promise.all([
    listarVentasIpn(filtros, POR_PAGINA, (pagina - 1) * POR_PAGINA),
    tiposDeVentaIpn(),
  ]);
  const paginas = Math.max(1, Math.ceil(resumen.cantidad / POR_PAGINA));
  const enlace = (p: number) => {
    const u = new URLSearchParams();
    if (filtros.q) u.set("q", filtros.q);
    if (filtros.tipo) u.set("tipo", filtros.tipo);
    if (filtros.cuenta) u.set("cuenta", filtros.cuenta);
    if (filtros.desde) u.set("desde", filtros.desde);
    if (filtros.hasta) u.set("hasta", filtros.hasta);
    if (filtros.clienteId !== null) u.set("cliente", String(filtros.clienteId));
    if (p > 1) u.set("pagina", String(p));
    const t = u.toString();
    return t ? `/ventas?${t}` : "/ventas";
  };

  if (tipos.length === 0) {
    return (
      <p className="rounded-btn border border-line p-6 text-sm">
        Todavía no se importó el historial. Exportá de iPN el &quot;Detalle de ventas realizadas&quot; de cada mes y corré{" "}
        <code className="rounded-sm bg-tint px-1">scripts/importar-ventas-ipn.ts</code> con esos archivos.
      </p>
    );
  }

  const tarjetas = [
    { label: "Comprobantes", valor: resumen.cantidad.toLocaleString("es-AR") },
    { label: "Neto", valor: peso.format(resumen.neto) },
    { label: "Total con impuestos", valor: peso.format(resumen.total) },
    {
      label: "Período",
      valor: resumen.desde && resumen.hasta ? `${fechaCorta(resumen.desde)} – ${fechaCorta(resumen.hasta)}` : "—",
    },
  ];

  return (
    <>
      <BuscadorVentas
        filtros={{
          q: filtros.q,
          tipo: filtros.tipo ?? "",
          cuenta: filtros.cuenta ?? "",
          desde: filtros.desde ?? "",
          hasta: filtros.hasta ?? "",
          cliente: filtros.clienteId !== null ? String(filtros.clienteId) : "",
        }}
        tipos={tipos.map((t) => ({ valor: t, etiqueta: NOMBRE_TIPO_IPN[t] ? `${t} · ${NOMBRE_TIPO_IPN[t]}` : t }))}
      />

      {filtros.clienteId !== null && (
        <p className="mb-4 text-sm">
          Solo las ventas del cliente{" "}
          <Link href={`/clientes/${filtros.clienteId}`} className="font-semibold text-brand hover:underline">
            {filas[0]?.cliente ?? `#${filtros.clienteId}`}
          </Link>
          .
        </p>
      )}

      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tarjetas.map((t) => (
          <div key={t.label} className="rounded-btn border border-line bg-tint p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">{t.label}</p>
            <p className="mt-2 text-xl font-bold text-brand">{t.valor}</p>
          </div>
        ))}
      </div>

      {filas.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">No hay comprobantes con esos filtros.</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-btn border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-tint text-xs uppercase tracking-wide">
                <tr>
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Comprobante</th>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-4 py-3">Vendedor</th>
                  <th className="px-4 py-3">Condición</th>
                  <th className="px-4 py-3 text-right">Neto</th>
                  <th className="px-4 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((v) => (
                  <tr key={v.id} className="border-t border-line">
                    <td className="whitespace-nowrap px-4 py-3">{fechaCorta(v.fecha)}</td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Link href={`/ventas/${v.id}`} className="font-semibold text-brand hover:underline" title={NOMBRE_TIPO_IPN[v.tipo] ?? v.tipo}>
                        {v.tipo} {formatoComprobante(v.puntoVenta, v.numero)}
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      {v.clienteId !== null ? (
                        <Link href={`/clientes/${v.clienteId}`} className="hover:underline">
                          <Resaltar texto={v.cliente ?? v.razonSocial} q={filtros.q} />
                        </Link>
                      ) : (
                        <>
                          <Resaltar texto={v.razonSocial ?? "—"} q={filtros.q} />{" "}
                          <span className="text-xs text-foreground/60">(sin vincular)</span>
                        </>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Resaltar texto={v.vendedor ?? "—"} q={filtros.q} />
                    </td>
                    <td className="px-4 py-3">{v.condicionVenta ?? "—"}</td>
                    <td className={`whitespace-nowrap px-4 py-3 text-right ${v.neto < 0 ? "text-danger" : ""}`}>{peso.format(v.neto)}</td>
                    <td className={`whitespace-nowrap px-4 py-3 text-right ${v.total < 0 ? "text-danger" : ""}`}>{peso.format(v.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {paginas > 1 && (
            <div className="mt-4 flex flex-wrap items-center gap-4 text-sm">
              <span>
                {(pagina - 1) * POR_PAGINA + 1}–{(pagina - 1) * POR_PAGINA + filas.length} de{" "}
                {resumen.cantidad.toLocaleString("es-AR")} · página {pagina} de {paginas}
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
              <span className="text-xs text-foreground/70">Los totales de arriba son de todos los comprobantes filtrados.</span>
            </div>
          )}
        </>
      )}
    </>
  );
}
