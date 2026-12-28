"use client";

import { useActionState } from "react";
import { Siren } from "lucide-react";
import { marcarUrgente, type UrgenteState } from "../actions";

/** Marca la OT como urgente (va primera en la cola de cada sector) o le saca la marca. */
export function BotonUrgente({ ordenId, urgente }: { ordenId: number; urgente: boolean }) {
  const [state, action, pending] = useActionState<UrgenteState, FormData>(marcarUrgente, undefined);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="id" value={ordenId} />
      <input type="hidden" name="urgente" value={urgente ? "0" : "1"} />
      <button type="submit" disabled={pending} className={`btn ${urgente ? "btn-secondary" : "btn-primary"} disabled:opacity-60`}>
        <Siren size={18} aria-hidden="true" />
        {pending ? "Guardando…" : urgente ? "Quitar urgente" : "Marcar urgente"}
      </button>
      {state?.error && (
        <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-xs">
          {state.error}
        </p>
      )}
    </form>
  );
}
