import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { formatearNumeroNotaVenta } from "@/lib/nota-venta";
import { listarNotasVenta } from "@/lib/notas-venta";

export default function NotasVentaPage() {
  return (
    <AppShell active="/notas-venta" title="Notas de venta" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando notas de venta…</p>}>
        <Lista />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fechaAr = (iso: string) => {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

async function Lista() {
  const usuario = await requerirPermiso("presupuestos.ver");
  // Sin "presupuestos.todos" solo las de presupuestos propios.
  const filas = await listarNotasVenta(tienePermiso(usuario, "presupuestos.todos") ? {} : { soloPresupuestosDe: usuario.id });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm">
        La nota de venta se emite desde el presupuesto (botón <strong>Nota de venta</strong>). Muestra las últimas 300.
      </p>
      {filas.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">Todavía no hay notas de venta.</p>
      ) : (
        <div className="overflow-x-auto rounded-btn border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Número</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Vendedor</th>
                <th className="px-4 py-3">Presupuesto</th>
                <th className="px-4 py-3 text-right">Total (s/IVA)</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.id} className={`border-t border-line ${f.estado === "anulada" ? "text-foreground/60" : ""}`}>
                  <td className="px-4 py-3">
                    <Link href={`/notas-venta/${f.id}`} className="font-semibold text-brand hover:underline">
                      {formatearNumeroNotaVenta(f.puntoVenta, f.numero)}
                    </Link>
                    {f.estado === "anulada" && <span className="ml-2 text-xs font-semibold text-danger">Anulada</span>}
                  </td>
                  <td className="px-4 py-3">{fechaAr(f.fecha)}</td>
                  <td className="px-4 py-3 font-semibold text-strong">{f.cliente}</td>
                  <td className="px-4 py-3">{f.vendedor ?? "—"}</td>
                  <td className="px-4 py-3">
                    <Link href={`/presupuestos/${f.presupuestoId}`} className="text-brand hover:underline">
                      {f.presupuesto}
                    </Link>
                  </td>
                  <td className={`px-4 py-3 text-right ${f.estado === "anulada" ? "line-through" : ""}`}>{peso.format(f.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
