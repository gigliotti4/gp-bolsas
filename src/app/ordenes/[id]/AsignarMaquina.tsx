"use client";

import { useActionState, useRef } from "react";
import { asignarMaquinaEtapa, type AsignarMaquinaState } from "../actions";

/** Maquina de una etapa que todavia no arranco: se guarda al elegirla. */
export function AsignarMaquina({
  etapaId,
  maquinaId,
  maquinas,
}: {
  etapaId: number;
  maquinaId: number | null;
  maquinas: { id: number; nombre: string }[];
}) {
  const [estado, accion, pendiente] = useActionState<AsignarMaquinaState, FormData>(asignarMaquinaEtapa, undefined);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={accion} className="flex flex-col gap-1">
      <input type="hidden" name="etapaId" value={etapaId} />
      <label className="etiqueta">
        Máquina asignada
        <select
          name="maquina"
          defaultValue={maquinaId ?? ""}
          onChange={() => form.current?.requestSubmit()}
          disabled={pendiente}
          className="input"
        >
          <option value="">Sin asignar</option>
          {maquinas.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nombre}
            </option>
          ))}
        </select>
      </label>
      {pendiente && <span className="text-xs text-foreground/70">Guardando…</span>}
      {estado?.error && <span className="aviso-error rounded-btn p-2 text-xs">{estado.error}</span>}
    </form>
  );
}
