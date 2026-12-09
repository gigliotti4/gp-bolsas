"use client";

import { useActionState, useState } from "react";
import { ImagePlus } from "lucide-react";
import { BotonBorrar } from "@/components/BotonBorrar";
import { IMAGEN_ACCEPT, validarImagen } from "@/lib/imagen-ot";
import {
  quitarImagenOrden,
  subirImagenOrden,
  type ImagenState,
} from "../actions";

const kb = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`;

/**
 * Muestra de la bolsa (foto o boceto con el logo del cliente) que acompaña a
 * la OT: se ve acá, en la tablet del sector y en el PDF.
 */
export function PanelImagen({
  ordenId,
  imagen,
  url,
  soloLectura = false,
}: {
  ordenId: number;
  imagen: { id: number; nombre: string; tamano: number } | null;
  url: string | null;
  /** Sin permiso de edicion de OT: se ve la muestra pero no se cambia. */
  soloLectura?: boolean;
}) {
  const [estado, accion, pendiente] = useActionState<ImagenState, FormData>(
    subirImagenOrden,
    undefined,
  );
  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const error = errorLocal ?? estado?.error;

  return (
    <section className="flex flex-col gap-4 rounded-btn border border-line p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">
        Muestra de la bolsa
      </p>

      {imagen && url ? (
        <div className="flex flex-wrap items-start gap-4">
          <a
            href={url}
            target="_blank"
            rel="noopener"
            className="block rounded-btn border border-line bg-tint p-1"
            title="Ver a tamaño completo"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- imagen servida por nuestra ruta, tamaño variable */}
            <img
              src={url}
              alt={`Muestra de la bolsa: ${imagen.nombre}`}
              className="max-h-64 max-w-full rounded-btn object-contain"
            />
          </a>
          <div className="flex flex-col gap-1 text-sm">
            <p className="font-semibold text-strong">{imagen.nombre}</p>
            <p className="text-foreground/70">
              {kb(imagen.tamano)} · se imprime en la OT y la ve el sector en la
              tablet.
            </p>
            {!soloLectura && (
              <div className="mt-2 flex items-center gap-2">
                <span className="text-xs">Quitar</span>
                <BotonBorrar
                  action={quitarImagenOrden}
                  id={imagen.id}
                  titulo="Quitar la muestra"
                />
              </div>
            )}
          </div>
        </div>
      ) : (
        <p className="text-sm text-foreground/70">
          Todavía no hay muestra. Subí una foto de la bolsa o el boceto con el
          logo como va a quedar (JPG o PNG, hasta 4 MB).
        </p>
      )}

      {!soloLectura && (
        <form
          action={accion}
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            const archivo = (
              e.currentTarget.elements.namedItem(
                "archivo",
              ) as HTMLInputElement | null
            )?.files?.[0];
            const mensaje = archivo
              ? validarImagen(archivo)
              : "Elegí una imagen.";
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
            <span>{imagen ? "Reemplazar por otra imagen" : "Imagen"}</span>
            <input
              type="file"
              name="archivo"
              accept={IMAGEN_ACCEPT}
              required
              className="input max-w-xs"
            />
          </label>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={pendiente}
          >
            <ImagePlus size={16} aria-hidden="true" />{" "}
            {pendiente ? "Subiendo…" : "Subir muestra"}
          </button>
        </form>
      )}

      {error && <p className="aviso-error text-sm">{error}</p>}
      {!error && estado?.ok && (
        <p className="text-sm text-brand">{estado.ok}</p>
      )}
    </section>
  );
}
