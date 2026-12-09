import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso } from "@/lib/auth";
import { dolarEfectivo } from "@/lib/dolar";
import { historialParametros, parametrosVigentes } from "@/lib/parametros";
import { actualizarDolarAhora } from "./actions";
import { ParametrosForm } from "./ParametrosForm";

export default function ParametrosPage() {
  return (
    <AppShell active="/parametros" title="Parámetros y costos" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando parámetros…</p>}>
        <Contenido />
      </Suspense>
    </AppShell>
  );
}

const FUENTES = { bna: "Banco Nación", dolarapi: "dolarapi.com (respaldo)", manual: "valor manual" } as const;

async function Contenido() {
  await requerirPermiso("parametros");
  const vigente = await parametrosVigentes();
  const [dolar, historial] = await Promise.all([
    dolarEfectivo(vigente.dolarModo, vigente.dolar),
    historialParametros(),
  ]);
  const hora = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

  return (
    <div className="flex max-w-5xl flex-col gap-8">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-btn border border-line bg-tint p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Dólar con el que se cotiza hoy</p>
          <p className="mt-1 text-3xl font-bold text-brand">${dolar.venta.toLocaleString("es-AR", { minimumFractionDigits: 2 })}</p>
          <p className="mt-1 text-xs">
            Venta · {FUENTES[dolar.fuente]}
            {dolar.fechaFuente && <> · informado {dolar.fechaFuente}</>}
            {dolar.obtenidoEn && <> · consultado {hora.format(dolar.obtenidoEn)}</>}
          </p>
          {dolar.desactualizado && (
            <p role="alert" className="mt-2 rounded-btn aviso-atencion px-3 py-1 text-xs">
              No se pudo actualizar en las últimas 24 horas: se usa la última cotización conocida.
            </p>
          )}
        </div>
        {vigente.dolarModo === "bna" && (
          <form action={actualizarDolarAhora}>
            <button type="submit" className="btn btn-secondary">Actualizar ahora</button>
          </form>
        )}
      </section>

      <ParametrosForm datos={vigente.datos} dolarModo={vigente.dolarModo} dolarManual={vigente.dolar} />

      <section>
        <h2 className="mb-3 text-lg">Historial de versiones</h2>
        <div className="overflow-x-auto rounded-btn border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Versión</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Autor</th>
                <th className="px-4 py-3">Motivo</th>
              </tr>
            </thead>
            <tbody>
              {historial.map((h) => (
                <tr key={h.id} className="border-t border-line">
                  <td className="px-4 py-2 font-semibold text-strong">#{h.id}{h.id === vigente.id && <span className="ml-2 rounded-btn bg-tint px-2 py-0.5 text-xs font-normal text-brand">vigente</span>}</td>
                  <td className="px-4 py-2">{hora.format(h.creadoEn)}</td>
                  <td className="px-4 py-2">{h.autor ?? "—"}</td>
                  <td className="px-4 py-2">{h.motivo ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
