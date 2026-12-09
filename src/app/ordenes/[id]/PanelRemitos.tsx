"use client";

import { useActionState } from "react";
import { PackageCheck } from "lucide-react";
import { BotonBorrar } from "@/components/BotonBorrar";
import type { RemitoConUsuario } from "@/lib/comprobantes";
import { resumenRemitos } from "@/lib/facturacion";
import { eliminarRemito, registrarRemito, type RemitoState } from "../actions";

const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const fechaCorta = (iso: string) => {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

/**
 * Entregas de la OT: remitos ya hechos (en iPN o a mano) que se registran con
 * lo entregado. Puede haber varios (entregas parciales).
 */
export function PanelRemitos({
  ordenId,
  remitos,
  transporteInicial,
  cantidadSugerida,
  unidadSugerida,
  hoy,
  cancelada,
  soloLectura = false,
}: {
  ordenId: number;
  remitos: RemitoConUsuario[];
  transporteInicial: string;
  cantidadSugerida: number | null;
  unidadSugerida: "unidades" | "kg";
  hoy: string;
  cancelada: boolean;
  /** Sin permiso de facturacion: se ven los remitos pero no se cargan. */
  soloLectura?: boolean;
}) {
  const [estado, accion, pendiente] = useActionState<RemitoState, FormData>(registrarRemito, undefined);

  return (
    <section className="flex flex-col gap-4 rounded-btn border border-line p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Remitos / entregas</p>
        <p className="text-sm font-semibold text-strong">{resumenRemitos(remitos)}</p>
      </div>

      {remitos.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-3 py-2">Remito</th>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2 text-right">Cantidad</th>
                <th className="px-3 py-2 text-right">Kg</th>
                <th className="px-3 py-2 text-right">Bultos</th>
                <th className="px-3 py-2">Transporte</th>
                <th className="px-3 py-2">Observaciones</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {remitos.map((r) => (
                <tr key={r.id} className="border-t border-line">
                  <td className="px-3 py-2 font-semibold text-strong">{r.numero}</td>
                  <td className="px-3 py-2">{fechaCorta(r.fecha)}</td>
                  <td className="px-3 py-2 text-right">{r.cantidad !== null ? n1.format(r.cantidad) : "—"}</td>
                  <td className="px-3 py-2 text-right">{r.kg !== null ? n1.format(r.kg) : "—"}</td>
                  <td className="px-3 py-2 text-right">{r.bultos ?? "—"}</td>
                  <td className="px-3 py-2">{r.transporte ?? "—"}</td>
                  <td className="px-3 py-2 text-xs">
                    {r.observaciones ?? "—"}
                    <span className="block text-foreground/70">{r.usuario}</span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <BotonBorrar action={eliminarRemito} id={r.id} titulo="Borrar este registro" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cancelada ? (
        <p className="text-sm">La orden está cancelada: no se registran entregas.</p>
      ) : soloLectura ? null : (
        <form action={accion} key={estado?.ok} className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <input type="hidden" name="ordenId" value={ordenId} />
          <label className="etiqueta">
            Número de remito
            <input name="numero" required maxLength={30} placeholder="0001-00004521" className="input" />
          </label>
          <label className="etiqueta">
            Fecha
            <input type="date" name="fecha" defaultValue={hoy} required className="input" />
          </label>
          <label className="etiqueta">
            {unidadSugerida === "kg" ? "Cantidad (kg entregados)" : "Cantidad (unidades)"}
            <input name="cantidad" inputMode="decimal" placeholder={cantidadSugerida !== null ? n1.format(cantidadSugerida) : ""} className="input" />
          </label>
          <label className="etiqueta">
            Kg
            <input name="kg" inputMode="decimal" className="input" />
          </label>
          <label className="etiqueta">
            Bultos
            <input name="bultos" inputMode="numeric" className="input" />
          </label>
          <label className="etiqueta">
            Transporte
            <input name="transporte" defaultValue={transporteInicial} maxLength={100} className="input" />
          </label>
          <label className="etiqueta col-span-2">
            Observaciones
            <input name="observaciones" maxLength={500} className="input" />
          </label>
          <div className="col-span-2 flex flex-wrap items-center gap-3 md:col-span-4">
            <button type="submit" disabled={pendiente} className="btn btn-primary disabled:opacity-60">
              <PackageCheck size={18} aria-hidden="true" /> Registrar remito
            </button>
            {estado?.error && <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">{estado.error}</p>}
            {estado?.ok && <p className="text-sm font-semibold text-brand">{estado.ok}</p>}
          </div>
        </form>
      )}
    </section>
  );
}
