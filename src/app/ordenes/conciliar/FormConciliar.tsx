"use client";

import { startTransition, useActionState, useState } from "react";
import { Check } from "lucide-react";
import { DECISIONES, ETIQUETA_DECISION, type Decision } from "@/lib/ot/conciliar";
import { ESTADOS_ADMIN, ETIQUETA_ESTADO_ADMIN } from "@/lib/tablero-ot";
import { conciliarOrden, type ConciliarState } from "./actions";

/** La decision sobre una OT vencida. No hay ninguna elegida de antemano: la toma una persona. */
export function FormConciliar({ id, numero, sinTerminar }: { id: number; numero: string; sinTerminar: string[] }) {
  const [state, action, pending] = useActionState<ConciliarState, FormData>(conciliarOrden, undefined);
  const [decision, setDecision] = useState<Decision | "">("");
  return (
    <form
      // Con onSubmit React no vacia el formulario si el servidor lo rechaza.
      onSubmit={(e) => {
        e.preventDefault();
        if (decision === "cancelada" && !confirm(`¿Cancelar la OT ${numero}?`)) return;
        const datos = new FormData(e.currentTarget);
        startTransition(() => action(datos));
      }}
      className="flex flex-col gap-2"
    >
      <input type="hidden" name="id" value={id} />
      <select
        name="decision"
        required
        value={decision}
        onChange={(e) => setDecision(e.target.value as Decision)}
        aria-label={`Qué pasó con la OT ${numero}`}
        className="input py-1 text-sm"
      >
        <option value="" disabled>
          ¿Qué pasó con esta OT?
        </option>
        {DECISIONES.map((d) => (
          <option key={d} value={d}>
            {ETIQUETA_DECISION[d]}
          </option>
        ))}
      </select>
      {decision === "vigente" && (
        <label className="etiqueta">
          Nueva fecha de entrega (optativa)
          <input type="date" name="fechaEntrega" className="input py-1 text-sm" />
        </label>
      )}
      {decision === "terminada" && (
        <>
          <label className="etiqueta">
            Cómo está ahora
            <select name="estadoAdmin" required defaultValue="" className="input py-1 text-sm">
              <option value="" disabled>
                Elegí…
              </option>
              {ESTADOS_ADMIN.map((e) => (
                <option key={e} value={e}>
                  {ETIQUETA_ESTADO_ADMIN[e]}
                </option>
              ))}
            </select>
          </label>
          {sinTerminar.length > 0 && <p className="text-xs">Se da por terminado sin cargar lo producido: {sinTerminar.join(", ")}.</p>}
        </>
      )}
      {decision !== "" && (
        <>
          <input name="nota" maxLength={300} aria-label="Nota" placeholder="Nota (optativa), ej.: salió con el remito 4521" className="input py-1 text-sm" />
          <button type="submit" disabled={pending} className="btn btn-primary self-start py-1 text-sm disabled:opacity-60">
            <Check size={16} aria-hidden="true" /> {pending ? "Guardando…" : "Guardar"}
          </button>
        </>
      )}
      {state?.error && (
        <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
    </form>
  );
}
