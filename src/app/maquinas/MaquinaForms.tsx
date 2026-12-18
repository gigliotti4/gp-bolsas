"use client";

import { useActionState } from "react";
import { Plus, Save } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";
import { DIAS_SEMANA_DEFECTO, HORAS_DIA_POR_SECTOR, horasSemana } from "@/lib/maquinas";
import { ETIQUETA_SECTOR, SECTORES, type Sector } from "@/lib/ot/opciones";
import { crearMaquina, crearOperario, guardarMaquina, guardarOperario, type MaquinaState } from "./actions";

const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

function Mensaje({ state }: { state: MaquinaState }) {
  if (state?.error)
    return (
      <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
        {state.error}
      </p>
    );
  if (state?.ok)
    return (
      <p role="status" className="rounded-btn bg-tint px-3 py-2 text-sm text-brand">
        {state.ok}
      </p>
    );
  return null;
}

export type MaquinaFila = {
  id: number;
  sector: Sector;
  nombre: string;
  codigo: string | null;
  horasPorDia: number;
  diasPorSemana: number;
  principal: boolean;
  activa: boolean;
};

/** Una fila editable de la tabla de maquinas. Los campos se asocian al form de la ultima celda (atributo form). */
export function FilaMaquina({ m }: { m: MaquinaFila }) {
  const [state, action, pending] = useActionState<MaquinaState, FormData>(guardarMaquina, undefined);
  const f = `maquina-${m.id}`;
  return (
    <tr className={`border-t border-line align-top ${m.activa ? "" : "opacity-60"}`}>
      <td className="px-3 py-2">
        <input form={f} name="nombre" defaultValue={m.nombre} required aria-label="Nombre" className="input min-w-48 py-1 text-sm" />
      </td>
      <td className="px-3 py-2">
        {m.sector === "extrusion" ? (
          <input form={f} name="codigo" defaultValue={m.codigo ?? ""} inputMode="numeric" aria-label="Número en la OT" className="input w-16 py-1 text-right text-sm" />
        ) : (
          <span className="text-foreground/50">—</span>
        )}
      </td>
      <td className="px-3 py-2">
        <input form={f} name="horasPorDia" defaultValue={n1.format(m.horasPorDia)} inputMode="decimal" required aria-label="Horas por día" className="input w-20 py-1 text-right text-sm" />
      </td>
      <td className="px-3 py-2">
        <input form={f} name="diasPorSemana" defaultValue={m.diasPorSemana} inputMode="numeric" required aria-label="Días por semana" className="input w-16 py-1 text-right text-sm" />
      </td>
      <td className="px-3 py-2 text-right font-semibold text-strong">{n1.format(horasSemana(m))} h</td>
      <td className="px-3 py-2 text-center">
        <input form={f} type="checkbox" name="principal" defaultChecked={m.principal} aria-label="Máquina principal" className="h-5 w-5" />
      </td>
      <td className="px-3 py-2 text-center">
        <input form={f} type="checkbox" name="activa" defaultChecked={m.activa} aria-label="Activa" className="h-5 w-5" />
      </td>
      <td className="px-3 py-2">
        <form id={f} action={action} className="flex flex-col items-end gap-1">
          <input type="hidden" name="id" value={m.id} />
          <BotonIcono type="submit" disabled={pending} icono={Save} titulo={`Guardar ${m.nombre}`} tono="brand" />
        </form>
        <Mensaje state={state} />
      </td>
    </tr>
  );
}

export function NuevaMaquinaForm() {
  const [state, action, pending] = useActionState<MaquinaState, FormData>(crearMaquina, undefined);
  return (
    <form action={action} key={state?.ok} className="flex max-w-4xl flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="etiqueta lg:col-span-2">
          Nombre
          <input name="nombre" required className="input" placeholder="Ej.: Extrusora 4" />
        </label>
        <label className="etiqueta">
          Sector
          <select name="sector" required defaultValue="" className="input">
            <option value="" disabled>
              Elegí…
            </option>
            {SECTORES.map((s) => (
              <option key={s} value={s}>
                {ETIQUETA_SECTOR[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="etiqueta">
          Horas por día
          <input name="horasPorDia" required inputMode="decimal" className="input" placeholder={`${HORAS_DIA_POR_SECTOR.extrusion} o ${HORAS_DIA_POR_SECTOR.impresion}`} />
        </label>
        <label className="etiqueta">
          Días por semana
          <input name="diasPorSemana" required inputMode="numeric" defaultValue={DIAS_SEMANA_DEFECTO} className="input" />
        </label>
        <label className="etiqueta">
          Número en la OT (extrusión)
          <input name="codigo" inputMode="numeric" className="input" placeholder="Ej.: 4" />
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" name="principal" className="h-5 w-5" /> Principal del sector
        </label>
        <input type="hidden" name="activa" value="on" />
      </div>
      <Mensaje state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          <Plus size={18} aria-hidden="true" /> {pending ? "Creando…" : "Agregar máquina"}
        </button>
      </div>
    </form>
  );
}

export type OperarioFila = { id: number; nombre: string; sector: Sector | null; activo: boolean };

function SelectorSector({ form, valor }: { form?: string; valor: Sector | null }) {
  return (
    <select form={form} name="sector" defaultValue={valor ?? ""} aria-label="Sector" className="input py-1 text-sm">
      <option value="">Varios sectores</option>
      {SECTORES.map((s) => (
        <option key={s} value={s}>
          {ETIQUETA_SECTOR[s]}
        </option>
      ))}
    </select>
  );
}

export function FilaOperario({ o }: { o: OperarioFila }) {
  const [state, action, pending] = useActionState<MaquinaState, FormData>(guardarOperario, undefined);
  const f = `operario-${o.id}`;
  return (
    <tr className={`border-t border-line align-top ${o.activo ? "" : "opacity-60"}`}>
      <td className="px-3 py-2">
        <input form={f} name="nombre" defaultValue={o.nombre} required aria-label="Nombre" className="input min-w-48 py-1 text-sm" />
      </td>
      <td className="px-3 py-2">
        <SelectorSector form={f} valor={o.sector} />
      </td>
      <td className="px-3 py-2 text-center">
        <input form={f} type="checkbox" name="activo" defaultChecked={o.activo} aria-label="Trabaja en la planta" className="h-5 w-5" />
        {/* Sin esto, una casilla destildada no viaja y se leeria como "activo". */}
        <input form={f} type="hidden" name="activo" value="off" />
      </td>
      <td className="px-3 py-2">
        <form id={f} action={action} className="flex flex-col items-end gap-1">
          <input type="hidden" name="id" value={o.id} />
          <BotonIcono type="submit" disabled={pending} icono={Save} titulo={`Guardar ${o.nombre}`} tono="brand" />
        </form>
        <Mensaje state={state} />
      </td>
    </tr>
  );
}

export function NuevoOperarioForm() {
  const [state, action, pending] = useActionState<MaquinaState, FormData>(crearOperario, undefined);
  return (
    <form action={action} key={state?.ok} className="flex max-w-3xl flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="etiqueta">
          Nombre
          <input name="nombre" required className="input" placeholder="Ej.: Gastón" />
        </label>
        <label className="etiqueta">
          Sector
          <SelectorSector valor={null} />
        </label>
      </div>
      <Mensaje state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          <Plus size={18} aria-hidden="true" /> {pending ? "Agregando…" : "Agregar persona"}
        </button>
      </div>
    </form>
  );
}
