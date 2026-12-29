"use client";

import { useActionState, useState } from "react";
import { MessageSquarePlus } from "lucide-react";
import { agregarNotaOt, borrarNotaOt, type NotaState } from "@/app/ordenes/notas-actions";
import { BotonBorrar } from "@/components/BotonBorrar";
import { MAX_TEXTO_NOTA } from "@/lib/ot/notas";

export type NotaParaPanel = { id: number; autor: string; fecha: string; texto: string; borrable: boolean };

/** Notas de la OT: las escribe cualquiera que la pueda abrir, en la oficina o en la tablet (`grande`). */
export function PanelNotas({ ordenId, notas, grande = false }: { ordenId: number; notas: NotaParaPanel[]; grande?: boolean }) {
  // Controlado: si el servidor rechaza la nota o falla la red, lo escrito no se pierde.
  const [texto, setTexto] = useState("");
  const [estado, accion, pendiente] = useActionState<NotaState>(async () => {
    try {
      const r = await agregarNotaOt(ordenId, texto);
      if (!r?.error) setTexto("");
      return r;
    } catch {
      return { error: "No se pudo guardar la nota. Fijate la conexión e intentá de nuevo." };
    }
  }, undefined);

  return (
    <section id="notas" className="flex scroll-mt-4 flex-col gap-3 rounded-btn border border-line p-4">
      <p className={`font-semibold uppercase tracking-wide text-foreground/70 ${grande ? "text-base" : "text-xs"}`}>Notas ({notas.length})</p>
      <form action={accion} className="flex flex-col items-start gap-2">
        <textarea
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          readOnly={pendiente}
          rows={2}
          maxLength={MAX_TEXTO_NOTA}
          aria-label="Nota nueva"
          placeholder="Escribí una nota para todos los que trabajan en esta OT"
          className={`input ${grande ? "text-lg" : "text-sm"}`}
        />
        <button type="submit" disabled={pendiente || !texto.trim()} className={`btn btn-secondary disabled:opacity-50 ${grande ? "btn-xl" : ""}`}>
          <MessageSquarePlus size={grande ? 24 : 16} aria-hidden="true" /> {pendiente ? "Guardando…" : "Agregar nota"}
        </button>
      </form>
      {estado?.error && (
        <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
          {estado.error}
        </p>
      )}
      {notas.length > 0 && (
        <ul className="divide-y divide-line">
          {notas.map((n) => (
            <li key={n.id} className="flex items-start justify-between gap-3 py-2">
              <div className="min-w-0">
                <p className={grande ? "text-base" : "text-xs"}>
                  <span className="font-semibold text-strong">{n.autor}</span> <span className="text-foreground/70">· {n.fecha}</span>
                </p>
                <p className={`whitespace-pre-line break-words ${grande ? "text-lg" : "text-sm"}`}>{n.texto}</p>
              </div>
              {n.borrable && <BotonBorrar action={borrarNotaOt} id={n.id} titulo="Borrar la nota" />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
