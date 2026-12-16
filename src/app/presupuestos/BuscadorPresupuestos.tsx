"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

type Props = {
  q: string;
  estado: string;
  /** Las opciones vienen del servidor: los estados viven en el schema de la base. */
  estados: { valor: string; etiqueta: string }[];
};

const ESPERA_MS = 250;

/**
 * Filtros del listado de presupuestos. Al tipear se actualiza la URL (con una
 * pequena espera) y el servidor vuelve a renderizar la tabla filtrada, como en
 * clientes y OT. El estado filtra al cambiar.
 */
export function BuscadorPresupuestos({ q, estado, estados }: Props) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [texto, setTexto] = useState(q);
  const [est, setEst] = useState(estado);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoEnviado = useRef(q);

  // Si la URL cambia desde afuera (atras/adelante, "Limpiar"), se refleja en el texto.
  // El estado vuelve a su valor porque la pagina monta el buscador con key={estado}.
  useEffect(() => {
    if (q !== ultimoEnviado.current) {
      ultimoEnviado.current = q;
      setTexto(q);
    }
  }, [q]);

  function navegar(nq: string, ne: string) {
    const u = new URLSearchParams();
    const limpio = nq.trim();
    if (limpio) u.set("q", limpio);
    if (ne) u.set("estado", ne);
    const t = u.toString();
    ultimoEnviado.current = limpio;
    startTransition(() => {
      router.replace(t ? `/presupuestos?${t}` : "/presupuestos", { scroll: false });
    });
  }

  function onTexto(valor: string) {
    setTexto(valor);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => navegar(valor, est), ESPERA_MS);
  }

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  return (
    <form
      className="mb-4 flex flex-wrap items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (temporizador.current) clearTimeout(temporizador.current);
        navegar(texto, est);
      }}
    >
      <input
        type="search"
        name="q"
        value={texto}
        onChange={(e) => onTexto(e.target.value)}
        placeholder="Buscar por cliente, número o vendedor"
        className="input max-w-xs"
        autoComplete="off"
        aria-label="Buscar presupuestos"
      />
      <select
        name="estado"
        value={est}
        onChange={(e) => {
          setEst(e.target.value);
          navegar(texto, e.target.value);
        }}
        className="input max-w-[11rem]"
        aria-label="Estado"
      >
        <option value="">Todos los estados</option>
        {estados.map((s) => (
          <option key={s.valor} value={s.valor}>
            {s.etiqueta}
          </option>
        ))}
      </select>
      {(q || estado) && (
        <Link href="/presupuestos" className="text-sm font-semibold text-brand hover:underline">
          Limpiar
        </Link>
      )}
      <span className="text-sm text-foreground/60" aria-live="polite">
        {pendiente ? "Buscando…" : ""}
      </span>
    </form>
  );
}
