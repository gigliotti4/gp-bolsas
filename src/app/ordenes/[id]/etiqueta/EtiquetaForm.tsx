"use client";

import { useActionState } from "react";
import type { OtTransporte } from "@/lib/ot/input";
import { guardarTransporteOrden, type TransporteState } from "../../actions";

function Campo({ etiqueta, name, valor, ancho }: { etiqueta: string; name: string; valor: string; ancho?: string }) {
  return (
    <label className={`etiqueta ${ancho ?? ""}`}>
      {etiqueta}
      <input name={name} defaultValue={valor} className="input" />
    </label>
  );
}

export function EtiquetaForm({
  ordenId,
  inicial,
  yaGuardada,
}: {
  ordenId: number;
  inicial: OtTransporte;
  yaGuardada: boolean;
}) {
  const [state, action, pending] = useActionState<TransporteState, FormData>(guardarTransporteOrden, undefined);
  const { remitente: r, destinatario: d } = inicial;
  const hayPdf = yaGuardada || state?.ok === true;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="ordenId" value={ordenId} />
      {state?.error && (
        <p role="alert" className="rounded-btn bg-red-50 px-4 py-3 text-sm text-red-800">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="rounded-btn bg-tint px-4 py-3 text-sm">
          Etiqueta guardada. Ya la podés imprimir.
        </p>
      )}

      <section className="rounded-btn border border-line p-4">
        <h2 className="mb-3 text-base">Remitente</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Campo etiqueta="Nombre" name="remNombre" valor={r.nombre} />
          <Campo etiqueta="DNI / CUIT" name="remDni" valor={r.dni} />
          <Campo etiqueta="Localidad" name="remLocalidad" valor={r.localidad} />
          <Campo etiqueta="Teléfono" name="remTelefono" valor={r.telefono} />
        </div>
      </section>

      <section className="rounded-btn border border-line p-4">
        <h2 className="mb-3 text-base">Destinatario</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Campo etiqueta="Nombre" name="destNombre" valor={d.nombre} ancho="lg:col-span-2" />
          <Campo etiqueta="DNI / CUIT" name="destDni" valor={d.dni} />
          <Campo etiqueta="Dirección" name="destDireccion" valor={d.direccion} ancho="lg:col-span-2" />
          <Campo etiqueta="Código postal" name="destCodigoPostal" valor={d.codigoPostal} />
          <Campo etiqueta="Localidad" name="destLocalidad" valor={d.localidad} ancho="lg:col-span-2" />
          <Campo etiqueta="Teléfono" name="destTelefono" valor={d.telefono} />
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 rounded-btn border border-line p-4 sm:grid-cols-3">
        <Campo etiqueta="Bultos" name="bultos" valor={inicial.bultos} />
        <Campo etiqueta="Observaciones" name="observaciones" valor={inicial.observaciones} ancho="sm:col-span-2" />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-50">
          {pending ? "Guardando…" : "Guardar etiqueta"}
        </button>
        {hayPdf && (
          <a href={`/ordenes/${ordenId}/etiqueta/pdf`} target="_blank" rel="noopener" className="btn btn-secondary">
            Imprimir etiqueta (PDF)
          </a>
        )}
        {!hayPdf && <p className="text-xs">Guardá los datos para poder imprimir.</p>}
      </div>
    </form>
  );
}
