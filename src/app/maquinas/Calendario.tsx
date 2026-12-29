"use client";

import { startTransition, useActionState } from "react";
import { CalendarPlus, Save, Trash2 } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";
import { ETIQUETA_CIERRE, MOTIVOS_CIERRE, type MotivoCierre } from "@/lib/calendario";
import { fechaCorta } from "@/lib/ot/formato";
import { agregarCierre, guardarMedicion, guardarMeta, quitarCierre, type CalendarioState } from "./calendario-actions";

function Mensaje({ state }: { state: CalendarioState }) {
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

export type CierreFila = { id: number; desde: string; hasta: string; motivo: MotivoCierre; detalle: string | null; maquina: string | null };

export function ListaCierres({ cierres, vacio }: { cierres: CierreFila[]; vacio: string }) {
  if (cierres.length === 0) return <p className="rounded-btn border border-line p-4 text-sm">{vacio}</p>;
  return (
    <ul className="flex max-w-3xl flex-col divide-y divide-line rounded-btn border border-line">
      {cierres.map((c) => {
        const dias = c.desde === c.hasta ? fechaCorta(c.desde) : `${fechaCorta(c.desde)} al ${fechaCorta(c.hasta)}`;
        return (
          <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
            <span className="flex min-w-0 flex-wrap gap-x-3">
              <span className="font-semibold tabular-nums text-strong">{dias}</span>
              <span>
                {ETIQUETA_CIERRE[c.motivo]}
                {c.detalle && `: ${c.detalle}`}
              </span>
              <span className="text-foreground/70">{c.maquina ?? "Toda la planta"}</span>
            </span>
            <form
              action={quitarCierre}
              onSubmit={(e) => {
                if (!confirm(`¿Quitar del calendario ${dias}? Esos días vuelven a contar como laborables.`)) e.preventDefault();
              }}
            >
              <input type="hidden" name="id" value={c.id} />
              <BotonIcono type="submit" icono={Trash2} titulo={`Quitar ${dias}`} tono="peligro" />
            </form>
          </li>
        );
      })}
    </ul>
  );
}

export function NuevoCierreForm({ maquinas }: { maquinas: { id: number; nombre: string }[] }) {
  const [state, action, pending] = useActionState<CalendarioState, FormData>(agregarCierre, undefined);
  return (
    // Con onSubmit React no vacia el formulario si el servidor lo rechaza; al agregarse, la key lo renueva.
    <form
      key={state?.alta}
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => action(datos));
      }}
      className="flex max-w-4xl flex-col gap-3"
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="etiqueta">
          Desde
          <input type="date" name="desde" required className="input" />
        </label>
        <label className="etiqueta">
          Hasta (si son varios)
          <input type="date" name="hasta" className="input" />
        </label>
        <label className="etiqueta">
          Motivo
          <select name="motivo" className="input" defaultValue="feriado">
            {MOTIVOS_CIERRE.map((m) => (
              <option key={m} value={m}>
                {ETIQUETA_CIERRE[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="etiqueta">
          Quién para
          <select name="maquinaId" className="input" defaultValue="">
            <option value="">Toda la planta</option>
            {maquinas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="etiqueta">
          Detalle
          <input name="detalle" maxLength={80} className="input" placeholder="Ej.: Navidad" />
        </label>
      </div>
      <Mensaje state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          <CalendarPlus size={18} aria-hidden="true" /> {pending ? "Agregando…" : "Agregar al calendario"}
        </button>
      </div>
    </form>
  );
}

export function MetaForm({ mes, kg }: { mes: string; kg: string }) {
  const [state, action, pending] = useActionState<CalendarioState, FormData>(guardarMeta, undefined);
  return (
    <form action={action} className="flex flex-col gap-3 rounded-btn border border-line p-4">
      <h3 className="font-semibold text-strong">Meta de extrusión</h3>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="etiqueta">
          Kg por mes
          <input name="kg" key={kg} required inputMode="decimal" defaultValue={kg} className="input text-right" />
        </label>
        <label className="etiqueta">
          Desde el mes
          <input type="month" name="mes" required defaultValue={mes} className="input" />
        </label>
      </div>
      <p className="text-xs">Los meses anteriores conservan la meta que tenían.</p>
      <Mensaje state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-secondary disabled:opacity-60">
          <Save size={16} aria-hidden="true" /> Guardar la meta
        </button>
      </div>
    </form>
  );
}

export function MedicionForm({ desde }: { desde: string | null }) {
  const [state, action, pending] = useActionState<CalendarioState, FormData>(guardarMedicion, undefined);
  return (
    <form action={action} className="flex flex-col gap-3 rounded-btn border border-line p-4">
      <h3 className="font-semibold text-strong">Inicio de la medición</h3>
      <label className="etiqueta">
        Se mide desde
        <input type="date" name="medicionDesde" key={desde} defaultValue={desde ?? ""} className="input" />
      </label>
      <p className="text-xs">
        El día que arranca el piloto con las tablets. Lo anterior no cuenta para la meta, las horas ni las paradas. Vacío: se mide todo.
      </p>
      <Mensaje state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-secondary disabled:opacity-60">
          <Save size={16} aria-hidden="true" /> Guardar el inicio
        </button>
      </div>
    </form>
  );
}
