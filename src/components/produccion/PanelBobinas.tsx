"use client";

import { useActionState, useState, type FormEvent } from "react";
import { useTransition } from "react";
import { Check, CircleCheck, Pencil, Plus, Trash2, Undo2, X } from "lucide-react";
import {
  editarBobina,
  marcarBobina,
  quitarBobina,
  registrarBobina,
  type BobinaState,
} from "@/app/produccion/bobinas-actions";
import { BotonIcono } from "@/components/BotonIcono";
import { diferenciaBobina, textoAvanceBobinas } from "@/lib/ot/bobinas";
import type { Sector } from "@/lib/ot/opciones";

export type BobinaPanel = {
  id: number;
  numero: number;
  metros: number;
  kg: number;
  extruidaEn: string;
  extruyo: string | null;
  extrusionTramoId: number | null;
  impresaEn: string | null;
  impresionTramoId: number | null;
  consumidaEn: string | null;
  confeccionTramoId: number | null;
};

const n = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const hora = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Argentina/Buenos_Aires",
});
const cuando = (iso: string | null) => (iso ? hora.format(new Date(iso)) : "—");
const conComa = (v: number) => String(v).replace(".", ",");

/**
 * Bobinas de la OT. En la tablet (`sector`) extrusion carga cada bobina al
 * terminarla e impresion o confeccion marcan cual imprimieron o usaron; lo de
 * este tramo se puede deshacer. Quien supervisa (`supervisa`) corrige todo,
 * tambien desde el detalle de la OT.
 */
export function PanelBobinas({
  bobinas,
  previstas,
  mtsPorBobina,
  kgPorMetro = null,
  conImpresion,
  sector,
  etapaId,
  trabajando = false,
  tramoAbiertoId = null,
  supervisa = false,
  grande = false,
}: {
  bobinas: BobinaPanel[];
  previstas: number;
  mtsPorBobina: number | null;
  /** Kg por metro que pide la OT: da el peso teorico de cada bobina por sus metros. */
  kgPorMetro?: number | null;
  conImpresion: boolean;
  /** Tablet de un sector: lo que ese sector hace con las bobinas. Sin sector: el detalle de la OT. */
  sector?: Sector;
  etapaId?: number;
  /** La etapa del sector esta en curso (hay tramo abierto). */
  trabajando?: boolean;
  tramoAbiertoId?: number | null;
  supervisa?: boolean;
  grande?: boolean;
}) {
  const [editando, setEditando] = useState<number | null>(null);
  const [estado, accion, pendiente] = useActionState<BobinaState, FormData>(async (prev, fd) => {
    const r = await (fd.get("_op") === "registrar"
      ? registrarBobina(prev, fd)
      : fd.get("_op") === "marcar"
        ? marcarBobina(prev, fd)
        : fd.get("_op") === "editar"
          ? editarBobina(prev, fd)
          : quitarBobina(prev, fd));
    if (r?.ok) setEditando(null);
    return r;
  }, undefined);
  const [, startTransition] = useTransition();
  // A mano, para que React no vacie el formulario si el servidor rechaza (p. ej. falta el peso).
  const enviar = (e: FormEvent<HTMLFormElement>, confirmar?: string) => {
    e.preventDefault();
    if (confirmar && !window.confirm(confirmar)) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => accion(fd));
  };

  const kg = bobinas.reduce((s, b) => s + b.kg, 0);
  const teorico = (metros: number) => (kgPorMetro ? kgPorMetro * metros : null);
  const metros = bobinas.reduce((s, b) => s + b.metros, 0);
  const impresas = bobinas.filter((b) => b.impresaEn).length;
  const usadas = bobinas.filter((b) => b.consumidaEn).length;
  const texto = grande ? "text-lg" : "text-sm";
  const input = `input ${grande ? "text-xl" : ""}`;
  const btn = grande ? "btn btn-xl" : "btn";
  const enTramo = (id: number | null) => tramoAbiertoId !== null && id === tramoAbiertoId;

  return (
    <section className="flex flex-col gap-3 rounded-btn border border-line p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-base font-semibold uppercase tracking-wide text-foreground/70">Bobinas</p>
        <p className={`${texto} sm:text-right`}>
          <span className="font-semibold text-strong">Extruidas {textoAvanceBobinas(bobinas.length, previstas)}</span>
          {bobinas.length > 0 && ` · ${n.format(kg)} kg · ${n.format(metros)} m`}
          {bobinas.length > 0 && kgPorMetro ? ` (teórico ${n.format(kgPorMetro * metros)} kg)` : ""}
          {conImpresion && ` · impresas ${impresas}`}
          {` · usadas ${usadas}`}
        </p>
      </div>

      {sector === "extrusion" && trabajando && etapaId !== undefined && (
        // La key cambia con cada bobina nueva: el formulario vuelve a estar vacio y no se carga dos veces la misma.
        <form key={bobinas.length} onSubmit={(e) => enviar(e)} className="flex flex-wrap items-end gap-3 rounded-btn bg-tint p-3">
          <input type="hidden" name="_op" value="registrar" />
          <input type="hidden" name="etapaId" value={etapaId} />
          <p className={`w-full font-semibold text-strong ${texto}`}>Bobina {bobinas.reduce((m, b) => Math.max(m, b.numero), 0) + 1} terminada</p>
          <label className="etiqueta">
            Metros
            <input name="metros" inputMode="decimal" defaultValue={mtsPorBobina ? conComa(mtsPorBobina) : ""} required className={`${input} w-32`} />
          </label>
          <label className="etiqueta">
            Peso (kg)
            <input name="kg" inputMode="decimal" required className={`${input} w-32`} placeholder="Pesala" />
          </label>
          <button type="submit" disabled={pendiente} className={`${btn} btn-primary disabled:opacity-60`}>
            <Plus size={grande ? 24 : 18} aria-hidden="true" /> {pendiente ? "Guardando…" : "Cargar bobina"}
          </button>
          <p className={`w-full text-foreground/70 ${grande ? "text-base" : "text-xs"}`}>
            Pesala con el cono.
            {kgPorMetro && mtsPorBobina ? ` Teórico: ${n.format(kgPorMetro * mtsPorBobina)} kg cada ${n.format(mtsPorBobina)} m.` : ""}
          </p>
        </form>
      )}
      {sector === "extrusion" && !trabajando && (
        <p className={texto}>Para cargar bobinas la tarea tiene que estar trabajando: iniciala o reanudala desde acá.</p>
      )}
      {(sector === "impresion" || sector === "confeccion") && !trabajando && (
        <p className={texto}>Para marcar bobinas, iniciá o reanudá la tarea.</p>
      )}

      {estado?.error && <p className={`aviso-error rounded-btn px-3 py-2 ${texto}`}>{estado.error}</p>}
      {estado?.ok && <p className={`rounded-btn bg-tint px-3 py-2 text-brand ${texto}`}>{estado.ok}</p>}

      {bobinas.length === 0 ? (
        <p className={texto}>Todavía no hay bobinas cargadas.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className={`w-full ${grande ? "text-base" : "text-sm"}`}>
            <thead>
              <tr className="border-b border-line text-left text-foreground/70">
                <th className="py-1 pr-3 font-semibold">N°</th>
                <th className="py-1 pr-3 text-right font-semibold">Metros</th>
                <th className="py-1 pr-3 text-right font-semibold">Kg</th>
                {kgPorMetro ? (
                  <>
                    <th className="py-1 pr-3 text-right font-semibold" title="Lo que tendría que pesar por sus metros, según la OT">
                      Teórico
                    </th>
                    <th className="py-1 pr-3 text-right font-semibold" title="Kg reales menos teóricos">
                      Dif.
                    </th>
                  </>
                ) : null}
                <th className="py-1 pr-3 font-semibold">Extruida</th>
                {conImpresion && <th className="py-1 pr-3 font-semibold">Impresa</th>}
                <th className="py-1 pr-3 font-semibold">Usada</th>
                <th className="py-1" aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {bobinas.map((b) => {
                const puedeExtr = supervisa || (sector === "extrusion" && enTramo(b.extrusionTramoId));
                const puedeImpr = supervisa || (sector === "impresion" && enTramo(b.impresionTramoId));
                const puedeConf = supervisa || (sector === "confeccion" && enTramo(b.confeccionTramoId));
                const marcable =
                  trabajando &&
                  etapaId !== undefined &&
                  ((sector === "impresion" && !b.impresaEn) || (sector === "confeccion" && !b.consumidaEn && (!conImpresion || b.impresaEn)));
                if (editando === b.id) {
                  return (
                    <tr key={b.id} className="border-b border-line">
                      <td colSpan={(conImpresion ? 7 : 6) + (kgPorMetro ? 2 : 0)} className="py-2">
                        <form onSubmit={(e) => enviar(e)} className="flex flex-wrap items-end gap-2">
                          <input type="hidden" name="_op" value="editar" />
                          <input type="hidden" name="bobinaId" value={b.id} />
                          <span className="font-semibold text-strong">Bobina {b.numero}</span>
                          <label className="etiqueta">
                            Metros
                            <input name="metros" inputMode="decimal" defaultValue={conComa(b.metros)} required className={`${input} w-28`} />
                          </label>
                          <label className="etiqueta">
                            Kg
                            <input name="kg" inputMode="decimal" defaultValue={conComa(b.kg)} required className={`${input} w-28`} autoFocus />
                          </label>
                          <BotonIcono icono={Check} titulo="Guardar la corrección" tono="brand" type="submit" disabled={pendiente} />
                          <BotonIcono icono={X} titulo="Cancelar" type="button" onClick={() => setEditando(null)} />
                        </form>
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr key={b.id} className="border-b border-line align-middle">
                    <td className="py-1 pr-3 font-semibold text-strong">{b.numero}</td>
                    <td className="py-1 pr-3 text-right">{n.format(b.metros)}</td>
                    <td className="py-1 pr-3 text-right">{n.format(b.kg)}</td>
                    {kgPorMetro ? <CeldasTeorico kg={b.kg} teorico={teorico(b.metros)} /> : null}
                    <td className="py-1 pr-3 whitespace-nowrap">
                      {cuando(b.extruidaEn)}
                      {b.extruyo && <span className="block text-xs text-foreground/70">{b.extruyo}</span>}
                    </td>
                    {conImpresion && <td className="py-1 pr-3 whitespace-nowrap">{b.impresaEn ? `✓ ${cuando(b.impresaEn)}` : "—"}</td>}
                    <td className="py-1 pr-3 whitespace-nowrap">{b.consumidaEn ? `✓ ${cuando(b.consumidaEn)}` : "—"}</td>
                    <td className="py-1 text-right">
                      <div className="flex items-center justify-end gap-1">
                        {marcable && (
                          <form onSubmit={(e) => enviar(e)}>
                            <input type="hidden" name="_op" value="marcar" />
                            <input type="hidden" name="etapaId" value={etapaId} />
                            <input type="hidden" name="bobinaId" value={b.id} />
                            <button type="submit" disabled={pendiente} className={`${grande ? "btn" : "btn py-1 text-sm"} btn-primary disabled:opacity-60`}>
                              <CircleCheck size={18} aria-hidden="true" /> {sector === "impresion" ? "Impresa" : "Usada"}
                            </button>
                          </form>
                        )}
                        {(sector === undefined || sector === "extrusion") && puedeExtr && !b.impresaEn && !b.consumidaEn && (
                          <>
                            <BotonIcono icono={Pencil} titulo={`Corregir la bobina ${b.numero}`} type="button" onClick={() => setEditando(b.id)} />
                            <form onSubmit={(e) => enviar(e, `¿Borrar la bobina ${b.numero} (${n.format(b.kg)} kg)?`)}>
                              <input type="hidden" name="_op" value="quitar" />
                              <input type="hidden" name="bobinaId" value={b.id} />
                              <input type="hidden" name="sector" value="extrusion" />
                              <BotonIcono icono={Trash2} titulo={`Borrar la bobina ${b.numero}`} tono="peligro" type="submit" disabled={pendiente} />
                            </form>
                          </>
                        )}
                        {sector === undefined && supervisa && (b.impresaEn || b.consumidaEn) && (
                          <BotonIcono icono={Pencil} titulo={`Corregir la bobina ${b.numero}`} type="button" onClick={() => setEditando(b.id)} />
                        )}
                        {(sector === undefined || sector === "impresion") && b.impresaEn && !b.consumidaEn && puedeImpr && (
                          <form onSubmit={(e) => enviar(e, `¿Sacarle la marca de impresa a la bobina ${b.numero}?`)}>
                            <input type="hidden" name="_op" value="quitar" />
                            <input type="hidden" name="bobinaId" value={b.id} />
                            <input type="hidden" name="sector" value="impresion" />
                            <BotonIcono icono={Undo2} titulo={`Sacar la marca de impresa a la bobina ${b.numero}`} tono="peligro" type="submit" disabled={pendiente} />
                          </form>
                        )}
                        {(sector === undefined || sector === "confeccion") && b.consumidaEn && puedeConf && (
                          <form onSubmit={(e) => enviar(e, `¿Sacarle la marca de usada a la bobina ${b.numero}?`)}>
                            <input type="hidden" name="_op" value="quitar" />
                            <input type="hidden" name="bobinaId" value={b.id} />
                            <input type="hidden" name="sector" value="confeccion" />
                            <BotonIcono icono={Undo2} titulo={`Sacar la marca de usada a la bobina ${b.numero}`} tono="peligro" type="submit" disabled={pendiente} />
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const pct1 = new Intl.NumberFormat("es-AR", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" });
const kgSigno = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2, signDisplay: "exceptZero" });

/** Peso teorico y diferencia: solo informa, sin marcar defectos (no hay tolerancias aprobadas). */
function CeldasTeorico({ kg, teorico }: { kg: number; teorico: number | null }) {
  const dif = diferenciaBobina(kg, teorico);
  return (
    <>
      <td className="py-1 pr-3 text-right text-foreground/70">{teorico === null ? "—" : n.format(teorico)}</td>
      <td className="py-1 pr-3 text-right whitespace-nowrap tabular-nums">
        {dif ? `${kgSigno.format(dif.kg)} (${pct1.format(dif.fraccion)})` : "—"}
      </td>
    </>
  );
}
