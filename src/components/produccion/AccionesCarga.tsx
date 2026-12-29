"use client";

import { useActionState, useState } from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { borrarCarga, editarCarga, type BorrarCargaState } from "@/app/produccion/actions";
import { BotonIcono } from "@/components/BotonIcono";

const n = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3, useGrouping: false });

/** Editar o borrar lo cargado en un tramo cerrado (supervisores), al lado de su fila. */
export function AccionesCarga({
  tramoId,
  producido,
  scrap,
  unidad,
  texto,
  porBobinas = false,
}: {
  tramoId: number;
  producido: number | null;
  scrap: number | null;
  /** Etiqueta de la unidad de lo producido ("kg", "m", "u."). */
  unidad: string;
  /** Lo cargado, para la confirmacion de borrar. */
  texto: string;
  /** Lo producido sale de sus bobinas: se corrige ahi; aca solo el scrap. */
  porBobinas?: boolean;
}) {
  const [editando, setEditando] = useState(false);
  // Al guardar bien se cierra el formulario.
  const [estadoEditar, editar, editandoPend] = useActionState<BorrarCargaState, FormData>(async (prev, datos) => {
    const r = await editarCarga(prev, datos);
    if (r?.ok) setEditando(false);
    return r;
  }, undefined);
  const [estadoBorrar, borrar, borrandoPend] = useActionState<BorrarCargaState, FormData>(borrarCarga, undefined);
  const hayCarga = producido !== null || scrap !== null;

  if (editando) {
    return (
      <form action={editar} className="flex flex-wrap items-end justify-end gap-2">
        <input type="hidden" name="tramoId" value={tramoId} />
        {porBobinas ? (
          <span className="w-full text-left text-xs">Lo producido sale de sus bobinas: corregí la bobina.</span>
        ) : (
          <label className="flex flex-col text-left text-xs">
            Producido ({unidad})
            <input name="producido" inputMode="decimal" defaultValue={producido === null ? "" : n.format(producido).replace(".", ",")} required className="input w-24 py-1" autoFocus />
          </label>
        )}
        <label className="flex flex-col text-left text-xs">
          Scrap (kg)
          <input name="scrap" inputMode="decimal" defaultValue={scrap === null ? "0" : n.format(scrap).replace(".", ",")} required className="input w-20 py-1" />
        </label>
        <BotonIcono icono={Check} titulo="Guardar la corrección" tono="brand" type="submit" disabled={editandoPend} />
        <BotonIcono icono={X} titulo="Cancelar" type="button" onClick={() => setEditando(false)} />
        {estadoEditar?.error && <span className="aviso-error w-full rounded-btn px-2 py-1 text-xs">{estadoEditar.error}</span>}
      </form>
    );
  }

  return (
    <div className="flex flex-col items-end">
      <div className="flex justify-end">
        <BotonIcono icono={Pencil} titulo={porBobinas ? "Corregir el scrap" : hayCarga ? "Editar esta carga" : "Cargar lo producido en este tramo"} type="button" onClick={() => setEditando(true)} />
        {hayCarga && !porBobinas && (
          <form
            action={borrar}
            onSubmit={(ev) => {
              if (!window.confirm(`¿Borrar esta carga (${texto})? Se resta del total de la etapa. El tiempo trabajado queda.`)) ev.preventDefault();
            }}
          >
            <input type="hidden" name="tramoId" value={tramoId} />
            <BotonIcono icono={Trash2} titulo="Borrar esta carga" tono="peligro" type="submit" disabled={borrandoPend} />
          </form>
        )}
      </div>
      {estadoBorrar?.error && <span className="aviso-error mt-1 rounded-btn px-2 py-1 text-xs">{estadoBorrar.error}</span>}
    </div>
  );
}
