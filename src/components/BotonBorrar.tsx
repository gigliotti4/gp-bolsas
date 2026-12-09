"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { BotonIcono } from "./BotonIcono";

/**
 * Borrado en dos pasos sin dialogos del navegador: el icono abre un
 * "¿Borrar? Sí / No" en linea y recien "Sí" manda el formulario.
 */
export function BotonBorrar({ action, id, titulo }: { action: (formData: FormData) => void | Promise<void>; id: number; titulo: string }) {
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando) return <BotonIcono icono={X} titulo={titulo} tono="peligro" onClick={() => setConfirmando(true)} />;
  return (
    <form action={action} className="inline-flex items-center gap-1 text-xs">
      <input type="hidden" name="id" value={id} />
      <span>¿Borrar?</span>
      <button type="submit" className="btn btn-secondary px-2 py-1 text-xs text-danger">
        Sí
      </button>
      <button type="button" onClick={() => setConfirmando(false)} className="btn btn-secondary px-2 py-1 text-xs">
        No
      </button>
    </form>
  );
}
