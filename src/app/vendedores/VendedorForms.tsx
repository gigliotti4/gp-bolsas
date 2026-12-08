"use client";

import { useActionState } from "react";
import { crearVendedor, guardarVendedor, type VendedorState } from "./actions";
import { Save } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";

function Mensaje({ state }: { state: VendedorState }) {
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

const pct = (v: number) => String(Math.round(v * 10000) / 100);

export function EditarVendedorForm({ id, nombre, comision }: { id: number; nombre: string; comision: number }) {
  const [state, action, pending] = useActionState<VendedorState, FormData>(guardarVendedor, undefined);
  return (
    <form action={action} className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <input name="nombre" defaultValue={nombre} required aria-label="Nombre" className="input max-w-56 py-1 text-sm" />
        <label className="flex items-center gap-1 text-sm">
          <input
            name="comision"
            defaultValue={pct(comision)}
            inputMode="decimal"
            aria-label="Comisión (%)"
            className="input w-20 py-1 text-right text-sm"
          />
          %
        </label>
        <BotonIcono type="submit" disabled={pending} icono={Save} titulo="Guardar nombre y comisión" tono="brand" />
      </div>
      <Mensaje state={state} />
    </form>
  );
}

export function NuevoVendedorForm() {
  const [state, action, pending] = useActionState<VendedorState, FormData>(crearVendedor, undefined);
  return (
    <form action={action} key={state?.ok} className="grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
      <label className="etiqueta">
        Nombre
        <input name="nombre" required className="input" />
      </label>
      <label className="etiqueta">
        Comisión (%)
        <input name="comision" defaultValue="0" inputMode="decimal" className="input" />
      </label>
      <div className="sm:col-span-2">
        <Mensaje state={state} />
      </div>
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          {pending ? "Creando…" : "Crear vendedor"}
        </button>
      </div>
    </form>
  );
}
