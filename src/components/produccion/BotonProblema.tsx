"use client";

import { useActionState, useState } from "react";
import { MessageSquarePlus, TriangleAlert, X } from "lucide-react";
import { agregarObservacionEtapa, marcarProblema, type EtapaState } from "@/app/produccion/actions";
import { MensajeEtapa } from "./AccionesEtapa";

/**
 * "Hay un problema" y "Agregar observación" para la tablet: cada uno abre un
 * cuadro de texto y guarda con hora.
 */
export function BotonProblema({ etapaId, grande = false }: { etapaId: number; grande?: boolean }) {
  const [modo, setModo] = useState<"problema" | "nota" | null>(null);
  // Dos hooks: useActionState toma la accion al montar, no se puede cambiar despues.
  const [stProblema, accProblema, pendProblema] = useActionState<EtapaState, FormData>(marcarProblema, undefined);
  const [stNota, accNota, pendNota] = useActionState<EtapaState, FormData>(agregarObservacionEtapa, undefined);
  const [state, action, pending] =
    modo === "problema" ? [stProblema, accProblema, pendProblema] : [stNota, accNota, pendNota];
  const btn = grande ? "btn btn-xl" : "btn";
  const tam = grande ? 24 : 18;

  return (
    <div className="flex flex-col gap-3">
      {modo === null ? (
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={() => setModo("problema")} className={`${btn} btn-secondary text-danger`}>
            <TriangleAlert size={tam} aria-hidden="true" /> Hay un problema
          </button>
          <button type="button" onClick={() => setModo("nota")} className={`${btn} btn-secondary`}>
            <MessageSquarePlus size={tam} aria-hidden="true" /> Agregar observación
          </button>
        </div>
      ) : (
        <form
          action={action}
          key={modo}
          className={`flex flex-col gap-3 rounded-btn border p-4 ${modo === "problema" ? "aviso-error" : "border-line bg-tint"}`}
        >
          <input type="hidden" name="etapaId" value={etapaId} />
          <label className="etiqueta">
            {modo === "problema" ? "¿Qué pasó? El encargado lo va a ver en la OT." : "Observación"}
            <textarea name="nota" required rows={3} maxLength={500} className={`input ${grande ? "text-lg" : ""}`} autoFocus />
          </label>
          <div className="flex flex-wrap gap-3">
            <button type="submit" disabled={pending} className={`${btn} btn-primary disabled:opacity-60`}>
              {modo === "problema" ? (
                <>
                  <TriangleAlert size={tam} aria-hidden="true" /> Avisar al encargado
                </>
              ) : (
                <>
                  <MessageSquarePlus size={tam} aria-hidden="true" /> Guardar
                </>
              )}
            </button>
            <button type="button" onClick={() => setModo(null)} className={`${btn} btn-secondary`}>
              <X size={tam} aria-hidden="true" /> Cancelar
            </button>
          </div>
        </form>
      )}
      <MensajeEtapa state={state} />
    </div>
  );
}
