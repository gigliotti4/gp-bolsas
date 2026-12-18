"use client";

import { useActionState, useState } from "react";
import { Check, Pause, Play, RotateCcw, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { accionEtapa, type EtapaState } from "@/app/produccion/actions";
import { ETIQUETA_ACCION, type AccionEtapa } from "@/lib/ot/etapas";
import { ETIQUETA_UNIDAD, UNIDADES_POR_SECTOR, type Sector, type UnidadProducido } from "@/lib/ot/opciones";
import { FUERA_DE_PLANTA } from "@/lib/maquinas";

const ICONO: Record<AccionEtapa, LucideIcon> = {
  iniciar: Play,
  pausar: Pause,
  reanudar: Play,
  terminar: Check,
  reabrir: RotateCcw,
};

export function MensajeEtapa({ state }: { state: EtapaState }) {
  if (state?.error) return <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-base">{state.error}</p>;
  if (state?.ok) return <p role="status" className="rounded-btn bg-tint px-3 py-2 text-base text-brand">{state.ok}</p>;
  return null;
}

/**
 * Botones iniciar / pausar / reanudar / terminar / reabrir de una etapa. Al
 * tocar Terminar se abre el formulario de cierre (producido, merma,
 * observaciones). `grande` es para la tablet (targets de 56 px).
 */
export function AccionesEtapa({
  etapaId,
  sector,
  acciones,
  grande = false,
  valoresCierre,
  maquinas = [],
  maquinaSugerida = null,
}: {
  etapaId: number;
  sector: Sector;
  acciones: AccionEtapa[];
  grande?: boolean;
  /** Para reabrir y volver a terminar: lo cargado la vez anterior. */
  valoresCierre?: { producido: number | null; unidad: UnidadProducido | null; merma: number | null };
  /** Maquinas activas del sector: al iniciar hay que elegir una. */
  maquinas?: { id: number; nombre: string }[];
  /** La que se propone (en extrusion, la de la OT). */
  maquinaSugerida?: number | null;
}) {
  const [state, action, pending] = useActionState<EtapaState, FormData>(accionEtapa, undefined);
  const [cerrando, setCerrando] = useState(false);
  // Si la etapa ya se termino (o se reabrio desde otro lado), el formulario de cierre deja de tener sentido.
  const mostrarCierre = cerrando && acciones.includes("terminar");
  const unidades = UNIDADES_POR_SECTOR[sector];
  const btn = grande ? "btn btn-xl" : "btn";

  if (acciones.length === 0 && !state) return null;

  return (
    <div className="flex flex-col gap-3">
      {!mostrarCierre && (
        <div className="flex flex-wrap gap-3">
          {acciones.map((a) =>
            a === "terminar" ? (
              <button key={a} type="button" onClick={() => setCerrando(true)} className={`${btn} btn-primary`}>
                <Check size={grande ? 24 : 18} aria-hidden="true" /> {ETIQUETA_ACCION[a]}
              </button>
            ) : (
              <form key={a} action={action} className={a === "iniciar" && maquinas.length > 0 ? "flex flex-wrap items-end gap-3" : undefined}>
                <input type="hidden" name="etapaId" value={etapaId} />
                <input type="hidden" name="accion" value={a} />
                {a === "iniciar" && maquinas.length > 0 && (
                  <label className="etiqueta">
                    Máquina
                    <select name="maquina" required defaultValue={maquinaSugerida ?? ""} className={`input ${grande ? "min-w-64 text-xl" : ""}`}>
                      <option value="" disabled>
                        Elegí la máquina…
                      </option>
                      {maquinas.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nombre}
                        </option>
                      ))}
                      {sector === "extrusion" && <option value={FUERA_DE_PLANTA}>Fuera de planta (la hace un tercero)</option>}
                    </select>
                  </label>
                )}
                <button type="submit" disabled={pending} className={`${btn} ${a === "iniciar" || a === "reanudar" ? "btn-primary" : "btn-secondary"} disabled:opacity-60`}>
                  {(() => {
                    const Icono = ICONO[a];
                    return <Icono size={grande ? 24 : 18} aria-hidden="true" />;
                  })()}{" "}
                  {ETIQUETA_ACCION[a]}
                </button>
              </form>
            ),
          )}
        </div>
      )}

      {mostrarCierre && (
        <form action={action} className="flex flex-col gap-3 rounded-btn border border-line bg-tint p-4">
          <input type="hidden" name="etapaId" value={etapaId} />
          <input type="hidden" name="accion" value="terminar" />
          <p className={`font-semibold text-strong ${grande ? "text-lg" : ""}`}>¿Cuánto se produjo?</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="etiqueta">
              Producido
              <input
                name="producido"
                inputMode="decimal"
                required
                defaultValue={valoresCierre?.producido ?? ""}
                className={`input ${grande ? "text-xl" : ""}`}
                autoFocus
              />
            </label>
            <label className="etiqueta">
              Unidad
              <select name="unidad" defaultValue={valoresCierre?.unidad ?? unidades[0]} className={`input ${grande ? "text-xl" : ""}`}>
                {unidades.map((u) => (
                  <option key={u} value={u}>
                    {ETIQUETA_UNIDAD[u]}
                  </option>
                ))}
              </select>
            </label>
            <label className="etiqueta">
              Merma (kg)
              <input name="merma" inputMode="decimal" defaultValue={valoresCierre?.merma ?? 0} className={`input ${grande ? "text-xl" : ""}`} />
            </label>
          </div>
          <label className="etiqueta">
            Observaciones (opcional)
            <textarea name="observaciones" rows={2} maxLength={1000} className="input" />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={pending} className={`${btn} btn-primary disabled:opacity-60`}>
              <Check size={grande ? 24 : 18} aria-hidden="true" /> {pending ? "Guardando…" : "Confirmar y terminar"}
            </button>
            <button type="button" onClick={() => setCerrando(false)} className={`${btn} btn-secondary`}>
              <X size={grande ? 24 : 18} aria-hidden="true" /> Cancelar
            </button>
          </div>
        </form>
      )}

      <MensajeEtapa state={state} />
    </div>
  );
}
