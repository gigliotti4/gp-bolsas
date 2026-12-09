"use client";

import { useActionState } from "react";
import { Factory } from "lucide-react";
import { pasarAProduccion, type ProduccionState } from "../actions";

/** Genera las etapas y manda la OT a las tablets. */
export function BotonPasarAProduccion({ ordenId, etapas }: { ordenId: number; etapas: string[] }) {
  const [state, action, pending] = useActionState<ProduccionState, FormData>(pasarAProduccion, undefined);
  return (
    <form action={action} className="flex flex-wrap items-center gap-3 rounded-btn border border-line bg-tint p-4">
      <input type="hidden" name="id" value={ordenId} />
      <div className="flex-1 text-sm">
        <p className="font-semibold text-strong">Todavía no está en producción.</p>
        <p>Se van a crear las etapas: {etapas.join(" → ")}.</p>
        {state?.error && (
          <p role="alert" className="mt-2 rounded-btn aviso-error px-3 py-2">
            {state.error}
          </p>
        )}
      </div>
      <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
        <Factory size={18} aria-hidden="true" /> {pending ? "Enviando…" : "Pasar a producción"}
      </button>
    </form>
  );
}
