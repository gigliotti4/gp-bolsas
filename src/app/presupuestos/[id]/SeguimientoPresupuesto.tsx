"use client";

import { useActionState } from "react";
import { CheckCircle2, MessageSquarePlus, Send, Undo2, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  describirEvento,
  VERBO_TRANSICION,
  type EstadoPresupuesto,
} from "@/lib/presupuesto-estados";
import type { EventoPresupuesto } from "@/lib/presupuestos";
import { agregarNotaPresupuesto, cambiarEstadoPresupuesto, type SeguimientoState } from "../actions";

const ICONO: Record<EstadoPresupuesto, LucideIcon> = {
  enviado: Send,
  aceptado: CheckCircle2,
  rechazado: XCircle,
  borrador: Undo2,
};

const fechaHora = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

function Mensaje({ state }: { state: SeguimientoState }) {
  if (state?.error) return <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">{state.error}</p>;
  if (state?.ok) return <p className="text-sm font-semibold text-brand">{state.ok}</p>;
  return null;
}

/**
 * Seguimiento comercial: botones de transicion (solo las permitidas), nota
 * opcional al cambiar de estado, notas sueltas y bitacora.
 */
export function SeguimientoPresupuesto({
  presupuestoId,
  transiciones,
  eventos,
  puedeEditar = true,
}: {
  presupuestoId: number;
  transiciones: EstadoPresupuesto[];
  eventos: EventoPresupuesto[];
  /** Sin permiso de edicion solo se ve el historial. */
  puedeEditar?: boolean;
}) {
  const [estadoCambio, accionCambio, pendCambio] = useActionState<SeguimientoState, FormData>(cambiarEstadoPresupuesto, undefined);
  const [estadoNota, accionNota, pendNota] = useActionState<SeguimientoState, FormData>(agregarNotaPresupuesto, undefined);

  return (
    <section className="grid grid-cols-1 gap-4 rounded-btn border border-line p-4 lg:grid-cols-2">
      <div className="flex flex-col gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Seguimiento</p>
        {transiciones.length > 0 ? (
          <form action={accionCambio} key={estadoCambio?.ok} className="flex flex-col gap-2">
            <input type="hidden" name="id" value={presupuestoId} />
            <label className="etiqueta">
              Comentario (opcional)
              <input name="nota" maxLength={500} placeholder="Ej.: mandado por WhatsApp, pidió descuento" className="input" />
            </label>
            <div className="flex flex-wrap gap-2">
              {transiciones.map((a) => {
                const Icono = ICONO[a];
                const primario = a === "aceptado" || a === "enviado";
                return (
                  <button
                    key={a}
                    type="submit"
                    name="estado"
                    value={a}
                    disabled={pendCambio}
                    className={`btn ${primario ? "btn-primary" : "btn-secondary"} disabled:opacity-60`}
                  >
                    <Icono size={18} aria-hidden="true" /> {VERBO_TRANSICION[a]}
                  </button>
                );
              })}
            </div>
            <Mensaje state={estadoCambio} />
          </form>
        ) : puedeEditar ? (
          <p className="text-sm">Este presupuesto ya no cambia de estado.</p>
        ) : null}

        {puedeEditar && (
        <form action={accionNota} key={`nota-${estadoNota?.ok ?? ""}-${eventos.length}`} className="mt-2 flex flex-col gap-2">
          <input type="hidden" name="id" value={presupuestoId} />
          <label className="etiqueta">
            Nota de seguimiento
            <textarea name="nota" required maxLength={500} rows={2} placeholder="Llamé al cliente, queda en confirmar cantidad…" className="input" />
          </label>
          <div>
            <button type="submit" disabled={pendNota} className="btn btn-secondary disabled:opacity-60">
              <MessageSquarePlus size={18} aria-hidden="true" /> Agregar nota
            </button>
          </div>
          <Mensaje state={estadoNota} />
        </form>
        )}
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground/70">Historial</p>
        {eventos.length === 0 ? (
          <p className="text-sm">Todavía no hay movimientos.</p>
        ) : (
          <ol className="flex flex-col gap-2 text-sm">
            {eventos.map((ev) => (
              <li key={ev.id} className="border-l-2 border-line pl-3">
                <p className={ev.tipo === "estado" ? "font-semibold text-brand" : "whitespace-pre-line text-strong"}>
                  {describirEvento(ev)}
                </p>
                {ev.tipo === "estado" && ev.nota && <p className="whitespace-pre-line text-strong">{ev.nota}</p>}
                <p className="text-xs text-foreground/70">
                  {fechaHora.format(ev.creadoEn)} · {ev.usuario}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
