"use client";

import { useState } from "react";
import { Ban } from "lucide-react";
import { anularNotaVenta } from "../actions";

/** Anular en dos pasos, sin dialogos del navegador. */
export function BotonAnular({ id }: { id: number }) {
  const [confirmando, setConfirmando] = useState(false);
  if (!confirmando) {
    return (
      <button type="button" onClick={() => setConfirmando(true)} className="btn btn-secondary text-danger">
        <Ban size={18} aria-hidden="true" /> Anular
      </button>
    );
  }
  return (
    <form action={anularNotaVenta} className="inline-flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="id" value={id} />
      <span>¿Anular la nota de venta? El número queda usado.</span>
      <button type="submit" className="btn btn-secondary text-danger">
        Sí, anular
      </button>
      <button type="button" onClick={() => setConfirmando(false)} className="btn btn-secondary">
        No
      </button>
    </form>
  );
}
