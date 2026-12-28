"use client";

import { useActionState, useState } from "react";
import { FileText, Image as ImageIcon, Paperclip } from "lucide-react";
import { BotonBorrar } from "@/components/BotonBorrar";
import { ARCHIVO_OT_ACCEPT, validarArchivoOt } from "@/lib/archivo-ot";
import { quitarArchivoOrden, subirArchivoOrden, type ArchivoState } from "../actions";

const kb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);

/** Archivos adjuntos de la OT: el PDF de Asana, planos, la orden de compra. */
export function PanelArchivos({
  ordenId,
  archivos,
  soloLectura = false,
}: {
  ordenId: number;
  archivos: { id: number; nombre: string; mime: string; tamano: number; origen: string | null; fecha: string }[];
  soloLectura?: boolean;
}) {
  const [estado, accion, pendiente] = useActionState<ArchivoState, FormData>(subirArchivoOrden, undefined);
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const error = errorLocal ?? estado?.error;

  return (
    <section className="flex flex-col gap-4 rounded-btn border border-line p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Archivos</p>
      {archivos.length === 0 ? (
        <p className="text-sm text-foreground/70">No hay archivos adjuntos.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {archivos.map((a) => {
            const Icono = a.mime === "application/pdf" ? FileText : ImageIcon;
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                <Icono size={18} className="text-brand" aria-hidden="true" />
                <a href={`/ordenes/${ordenId}/archivos/${a.id}`} target="_blank" rel="noopener" className="font-semibold text-strong hover:text-brand hover:underline">
                  {a.nombre}
                </a>
                <span className="text-foreground/60">
                  {kb(a.tamano)} · {a.origen === "asana" ? "importado de Asana" : a.fecha}
                </span>
                {!soloLectura && <BotonBorrar action={quitarArchivoOrden} id={a.id} titulo={`Quitar ${a.nombre}`} />}
              </li>
            );
          })}
        </ul>
      )}

      {!soloLectura && (
        <form
          action={accion}
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            const archivo = (e.currentTarget.elements.namedItem("archivo") as HTMLInputElement | null)?.files?.[0];
            const mensaje = archivo ? validarArchivoOt(archivo) : "Elegí un archivo.";
            if (mensaje) {
              e.preventDefault();
              setErrorLocal(mensaje);
            } else {
              setErrorLocal(null);
            }
          }}
        >
          <input type="hidden" name="ordenId" value={ordenId} />
          <label className="flex flex-col gap-1 text-sm">
            <span>Archivo (PDF, JPG o PNG, hasta 4 MB)</span>
            <input type="file" name="archivo" accept={ARCHIVO_OT_ACCEPT} required className="input max-w-xs" />
          </label>
          <button type="submit" className="btn btn-secondary" disabled={pendiente}>
            <Paperclip size={16} aria-hidden="true" /> {pendiente ? "Subiendo…" : "Adjuntar"}
          </button>
        </form>
      )}
      {error && <p className="aviso-error text-sm">{error}</p>}
      {!error && estado?.ok && <p className="text-sm text-brand">{estado.ok}</p>}
    </section>
  );
}
