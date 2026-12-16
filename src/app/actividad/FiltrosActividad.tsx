"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ENTIDADES_HISTORIAL } from "@/lib/historial";

type Props = {
  usuario: string;
  entidad: string;
  desde: string;
  hasta: string;
  usuarios: { id: number; nombre: string }[];
};

/** Filtros de /actividad: cada cambio actualiza la URL y el servidor vuelve a armar la lista. La pagina lo monta con key de los filtros. */
export function FiltrosActividad({ usuario, entidad, desde, hasta, usuarios }: Props) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const actual = { usuario, entidad, desde, hasta };

  function navegar(cambio: Partial<typeof actual>) {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...actual, ...cambio })) if (v) u.set(k, v);
    const t = u.toString();
    startTransition(() => router.replace(t ? `/actividad?${t}` : "/actividad", { scroll: false }));
  }

  const hayFiltros = Boolean(usuario || entidad || desde || hasta);

  return (
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <label className="etiqueta">
        Usuario
        <select defaultValue={usuario} onChange={(e) => navegar({ usuario: e.target.value })} className="input max-w-[14rem]">
          <option value="">Todos</option>
          {usuarios.map((x) => (
            <option key={x.id} value={x.id}>
              {x.nombre}
            </option>
          ))}
        </select>
      </label>
      <label className="etiqueta">
        Qué
        <select defaultValue={entidad} onChange={(e) => navegar({ entidad: e.target.value })} className="input max-w-[11rem]">
          <option value="">Presupuestos y OT</option>
          {ENTIDADES_HISTORIAL.map((x) => (
            <option key={x} value={x}>
              {x === "ot" ? "Solo OT" : "Solo presupuestos"}
            </option>
          ))}
        </select>
      </label>
      <label className="etiqueta">
        Desde
        <input type="date" defaultValue={desde} onChange={(e) => navegar({ desde: e.target.value })} className="input" />
      </label>
      <label className="etiqueta">
        Hasta
        <input type="date" defaultValue={hasta} onChange={(e) => navegar({ hasta: e.target.value })} className="input" />
      </label>
      {hayFiltros && (
        <Link href="/actividad" className="pb-2 text-sm font-semibold text-brand hover:underline">
          Limpiar
        </Link>
      )}
      <span className="pb-2 text-sm text-foreground/60" aria-live="polite">
        {pendiente ? "Buscando…" : ""}
      </span>
    </div>
  );
}

