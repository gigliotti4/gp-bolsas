"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import { sincronizarAhora, type SincronizarState } from "./actions";

export function BotonSincronizar() {
  const [estado, accion, pendiente] = useActionState<SincronizarState, FormData>(sincronizarAhora, undefined);
  return (
    <form action={accion} className="flex flex-col gap-2">
      <button type="submit" className="btn btn-primary self-start" disabled={pendiente}>
        <RefreshCw size={16} aria-hidden="true" className={pendiente ? "animate-spin" : undefined} /> {pendiente ? "Sincronizando…" : "Sincronizar ahora"}
      </button>
      {estado?.error && <p className="aviso-error text-sm">{estado.error}</p>}
      {estado?.ok && <p className="text-sm text-brand">{estado.ok}</p>}
    </form>
  );
}
