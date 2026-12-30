"use client";

import { useActionState, useState, useTransition, type FormEvent } from "react";
import { ArrowRightLeft, Check, Pause, Play, RotateCcw, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { accionEtapa, type EtapaState } from "@/app/produccion/actions";
import { ETIQUETA_ACCION, type AccionEtapa } from "@/lib/ot/etapas";
import { ETIQUETA_UNIDAD, UNIDADES_POR_SECTOR, type Sector, type UnidadProducido } from "@/lib/ot/opciones";
import { ETIQUETA_MOTIVO, MOTIVOS_PARADA, scrapObligatorio, type TipoCarga } from "@/lib/ot/tramos";
import { FUERA_DE_PLANTA } from "@/lib/maquinas";

const ICONO: Record<AccionEtapa, LucideIcon> = {
  iniciar: Play,
  pausar: Pause,
  reanudar: Play,
  turno: ArrowRightLeft,
  terminar: Check,
  reabrir: RotateCcw,
};

/** Acciones que abren el formulario de carga (cierran el tramo). */
const CON_CARGA: readonly AccionEtapa[] = ["pausar", "turno", "terminar"];

const TITULO_CARGA: Record<TipoCarga, string> = {
  pausar: "Pausar: ¿cuánto se produjo desde la última carga?",
  turno: "Cambio de turno: ¿cuánto produjo el turno que se va?",
  terminar: "Terminar: ¿cuánto se produjo desde la última carga?",
};
const CONFIRMAR_CARGA: Record<TipoCarga, string> = {
  pausar: "Pausar la máquina",
  turno: "Registrar el cambio",
  terminar: "Confirmar y terminar",
};

const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

export function MensajeEtapa({ state }: { state: EtapaState }) {
  if (state?.error) return <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-base">{state.error}</p>;
  if (state?.ok) return <p role="status" className="rounded-btn bg-tint px-3 py-2 text-base text-brand">{state.ok}</p>;
  return null;
}

type Opcion = { id: number; nombre: string };

/**
 * Botones de una etapa. Iniciar y reanudar piden la maquina y quien trabaja;
 * pausar, cambio de turno y terminar abren la carga de lo producido y el
 * scrap desde la carga anterior (pausar pide ademas el motivo; el cambio de
 * turno, quien entra). `grande` es para la tablet (targets de 56 px).
 */
export function AccionesEtapa({
  etapaId,
  sector,
  acciones,
  grande = false,
  acumulado,
  maquinas = [],
  maquinaSugerida = null,
  operarios = [],
  operarioSugerido = null,
  porBobinas,
}: {
  etapaId: number;
  sector: Sector;
  acciones: AccionEtapa[];
  grande?: boolean;
  /** Lo cargado hasta ahora en la etapa: la unidad queda fija y se muestra el total. */
  acumulado?: { producido: number | null; unidad: UnidadProducido | null; merma: number | null };
  /** Maquinas activas del sector: al iniciar o reanudar hay que elegir una. */
  maquinas?: Opcion[];
  /** La que se propone (la de la etapa o, en extrusion, la de la OT). */
  maquinaSugerida?: number | null;
  /** Personal del sector: al arrancar y en el cambio de turno hay que elegir. */
  operarios?: Opcion[];
  /** Quien trabajo en el ultimo tramo (se propone al reanudar). */
  operarioSugerido?: number | null;
  /** OT por bobinas (extrusion e impresion): lo producido del tramo sale de sus bobinas, no se escribe. */
  porBobinas?: { cantidad: number; producido: number; unidad: UnidadProducido };
}) {
  const [abierta, setAbierta] = useState<TipoCarga | null>(null);
  const [state, action, pending] = useActionState<EtapaState, FormData>(async (prev, fd) => {
    const r = await accionEtapa(prev, fd);
    if (r?.ok) setAbierta(null);
    return r;
  }, undefined);
  const [, startTransition] = useTransition();
  // Se envia a mano para que React no vacie el formulario: si el servidor rechaza la carga, lo escrito queda.
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    startTransition(() => action(fd));
  };
  // Si la etapa cambio (otra tablet, o ya se guardo), el formulario de carga deja de tener sentido.
  const carga = abierta && acciones.includes(abierta) ? abierta : null;
  const unidades = UNIDADES_POR_SECTOR[sector];
  const unidadFija = acumulado?.unidad ?? (unidades.length === 1 ? unidades[0] : null);
  const btn = grande ? "btn btn-xl" : "btn";
  const input = `input ${grande ? "text-xl" : ""}`;
  const icono = (a: AccionEtapa) => {
    const Icono = ICONO[a];
    return <Icono size={grande ? 24 : 18} aria-hidden="true" />;
  };
  // Terminar una pausada: lo producido ya se cargo al pausar, solo se agrega si quedo algo.
  const producidoOpcional = carga === "terminar" && acciones.includes("reanudar");
  const conScrapObligatorio = carga !== null && scrapObligatorio(sector, carga);

  if (acciones.length === 0 && !state) return null;

  const selectorOperario = (nombre: string, etiqueta: string, sugerido: number | null) =>
    operarios.length > 0 && (
      <label className="etiqueta">
        {etiqueta}
        <select name={nombre} required defaultValue={sugerido ?? ""} className={`${input} ${grande ? "min-w-56" : ""}`}>
          <option value="" disabled>
            Elegí la persona…
          </option>
          {operarios.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre}
            </option>
          ))}
        </select>
      </label>
    );

  return (
    <div className="flex flex-col gap-3">
      {!carga && (
        <div className="flex flex-wrap items-end gap-3">
          {acciones.map((a) =>
            CON_CARGA.includes(a) ? (
              <button
                key={a}
                type="button"
                onClick={() => setAbierta(a as TipoCarga)}
                className={`${btn} ${a === "terminar" ? "btn-primary" : "btn-secondary"}`}
              >
                {icono(a)} {ETIQUETA_ACCION[a]}
              </button>
            ) : (
              <form key={a} onSubmit={enviar} className="flex flex-wrap items-end gap-3 max-sm:w-full max-sm:[&>label]:w-full">
                <input type="hidden" name="etapaId" value={etapaId} />
                <input type="hidden" name="accion" value={a} />
                {(a === "iniciar" || a === "reanudar") && maquinas.length > 0 && (
                  <label className="etiqueta">
                    Máquina
                    <select name="maquina" required defaultValue={maquinaSugerida ?? ""} className={`${input} ${grande ? "min-w-64" : ""}`}>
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
                {(a === "iniciar" || a === "reanudar") && selectorOperario("operario", "Quién trabaja", operarioSugerido)}
                <button
                  type="submit"
                  disabled={pending}
                  className={`${btn} ${a === "iniciar" || a === "reanudar" ? "btn-primary" : "btn-secondary"} disabled:opacity-60`}
                >
                  {icono(a)} {ETIQUETA_ACCION[a]}
                </button>
              </form>
            ),
          )}
        </div>
      )}

      {carga && (
        <form onSubmit={enviar} className="flex flex-col gap-3 rounded-btn border border-line bg-tint p-4">
          <input type="hidden" name="etapaId" value={etapaId} />
          <input type="hidden" name="accion" value={carga} />
          <p className={`font-semibold text-strong ${grande ? "text-lg" : ""}`}>{TITULO_CARGA[carga]}</p>
          {acumulado?.producido != null && acumulado.unidad && (
            <p className="text-sm">
              Cargado hasta ahora en la etapa: {n1.format(acumulado.producido)} {ETIQUETA_UNIDAD[acumulado.unidad]}
              {acumulado.merma != null && ` · scrap ${n1.format(acumulado.merma)} kg`}
            </p>
          )}
          {porBobinas && (
            <p className={`rounded-btn bg-surface p-3 ${grande ? "text-lg" : "text-sm"}`}>
              Producido en este tramo:{" "}
              <span className="font-semibold text-strong">
                {porBobinas.cantidad} {porBobinas.cantidad === 1 ? "bobina" : "bobinas"} · {n1.format(porBobinas.producido)} {ETIQUETA_UNIDAD[porBobinas.unidad]}
              </span>
              . Sale de las bobinas cargadas; si falta alguna, cargala antes.
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {!porBobinas && (
            <label className="etiqueta">
              Producido{unidadFija ? ` (${ETIQUETA_UNIDAD[unidadFija]})` : ""}
              <input
                name="producido"
                inputMode="decimal"
                required={!producidoOpcional}
                placeholder={producidoOpcional ? "0" : undefined}
                className={input}
                autoFocus
              />
            </label>
            )}
            {porBobinas ? null : unidadFija ? (
              <input type="hidden" name="unidad" value={unidadFija} />
            ) : (
              <label className="etiqueta">
                Unidad
                <select name="unidad" defaultValue={unidades[0]} className={input}>
                  {unidades.map((un) => (
                    <option key={un} value={un}>
                      {ETIQUETA_UNIDAD[un]}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="etiqueta">
              Scrap (kg){conScrapObligatorio ? " · obligatorio" : ""}
              <input
                name="scrap"
                inputMode="decimal"
                placeholder={conScrapObligatorio ? undefined : "0"}
                required={conScrapObligatorio}
                className={input}
              />
            </label>
          </div>
          {carga === "pausar" && (
            <label className="etiqueta">
              ¿Por qué se para la máquina?
              <select name="motivo" required defaultValue="" className={input}>
                <option value="" disabled>
                  Elegí el motivo…
                </option>
                {MOTIVOS_PARADA.map((m) => (
                  <option key={m} value={m}>
                    {ETIQUETA_MOTIVO[m]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {carga === "turno" && selectorOperario("operario", "Quién entra", null)}
          <label className="etiqueta">
            {carga === "pausar" ? "Nota (con «Otro», contá qué pasó)" : "Nota (opcional)"}
            <textarea name="nota" rows={2} maxLength={500} className="input" />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={pending} className={`${btn} btn-primary disabled:opacity-60`}>
              {icono(carga)} {pending ? "Guardando…" : CONFIRMAR_CARGA[carga]}
            </button>
            <button type="button" onClick={() => setAbierta(null)} className={`${btn} btn-secondary`}>
              <X size={grande ? 24 : 18} aria-hidden="true" /> Cancelar
            </button>
          </div>
        </form>
      )}

      <MensajeEtapa state={state} />
    </div>
  );
}
