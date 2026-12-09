"use client";

import { useActionState } from "react";
import { crearVendedor, guardarComisiones, guardarVendedor, type VendedorState } from "./actions";
import { Save } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";
import { CANALES_VENTA, ETIQUETA_CANAL, fraccionAPorcentaje, type ReglasComision } from "@/lib/comisiones";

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

export function EditarVendedorForm({ id, nombre }: { id: number; nombre: string }) {
  const [state, action, pending] = useActionState<VendedorState, FormData>(guardarVendedor, undefined);
  return (
    <form action={action} className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <input name="nombre" defaultValue={nombre} required aria-label="Nombre" className="input max-w-56 py-1 text-sm" />
        <BotonIcono type="submit" disabled={pending} icono={Save} titulo="Guardar el nombre" tono="brand" />
      </div>
      <Mensaje state={state} />
    </form>
  );
}

export function NuevoVendedorForm() {
  const [state, action, pending] = useActionState<VendedorState, FormData>(crearVendedor, undefined);
  return (
    <form action={action} key={state?.ok} className="flex max-w-3xl flex-col gap-4">
      <label className="etiqueta max-w-sm">
        Nombre
        <input name="nombre" required className="input" />
      </label>
      <Mensaje state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          {pending ? "Creando…" : "Crear vendedor"}
        </button>
      </div>
    </form>
  );
}

/** Tabla de porcentajes por canal: primera compra del cliente y compras siguientes. */
export function ComisionesForm({ reglas }: { reglas: ReglasComision }) {
  const [state, action, pending] = useActionState<VendedorState, FormData>(guardarComisiones, undefined);
  return (
    <form action={action} className="flex max-w-3xl flex-col gap-4">
      <div className="overflow-x-auto rounded-btn border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-tint text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">Canal</th>
              <th className="px-4 py-3">Primera compra (%)</th>
              <th className="px-4 py-3">Compras siguientes (%)</th>
            </tr>
          </thead>
          <tbody>
            {CANALES_VENTA.map((canal) => (
              <tr key={canal} className="border-t border-line">
                <td className="px-4 py-3 font-semibold text-strong">{ETIQUETA_CANAL[canal]}</td>
                <td className="px-4 py-3">
                  <input
                    name={`${canal}.primera`}
                    defaultValue={fraccionAPorcentaje(reglas[canal].primera)}
                    inputMode="decimal"
                    aria-label={`${ETIQUETA_CANAL[canal]}: primera compra (%)`}
                    className="input w-24 py-1 text-right text-sm"
                  />
                </td>
                <td className="px-4 py-3">
                  <input
                    name={`${canal}.siguientes`}
                    defaultValue={fraccionAPorcentaje(reglas[canal].siguientes)}
                    inputMode="decimal"
                    aria-label={`${ETIQUETA_CANAL[canal]}: compras siguientes (%)`}
                    className="input w-24 py-1 text-right text-sm"
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Mensaje state={state} />
      <div>
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          <Save size={18} aria-hidden="true" /> {pending ? "Guardando…" : "Guardar comisiones"}
        </button>
      </div>
    </form>
  );
}
