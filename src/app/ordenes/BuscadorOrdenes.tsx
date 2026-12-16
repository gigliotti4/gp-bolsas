"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { ESTADOS_OT, ETIQUETA_ESTADO_OT } from "@/lib/ot/opciones";

type Props = {
  q: string;
  estado: string;
  mes: string;
};

const ESPERA_MS = 250;

/**
 * Filtros del listado de OT. Al tipear se actualiza la URL (con una pequena
 * espera) y el servidor vuelve a renderizar la tabla filtrada, como en clientes.
 */
export function BuscadorOrdenes({ q, estado, mes }: Props) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [texto, setTexto] = useState(q);
  const [est, setEst] = useState(estado);
  const [m, setM] = useState(mes);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoEnviado = useRef(q);

  // Si la URL cambia desde afuera (atras/adelante, "Limpiar"), se refleja en el texto.
  // Estado y mes vuelven a su valor porque la pagina monta el buscador con key={estado|mes}.
  useEffect(() => {
    if (q !== ultimoEnviado.current) {
      ultimoEnviado.current = q;
      setTexto(q);
    }
  }, [q]);

  function navegar(nq: string, ne: string, nm: string) {
    const u = new URLSearchParams();
    const limpio = nq.trim();
    if (limpio) u.set("q", limpio);
    if (ne) u.set("estado", ne);
    if (nm) u.set("mes", nm);
    const t = u.toString();
    ultimoEnviado.current = limpio;
    startTransition(() => {
      router.replace(t ? `/ordenes?${t}` : "/ordenes", { scroll: false });
    });
  }

  function onTexto(valor: string) {
    setTexto(valor);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => navegar(valor, est, m), ESPERA_MS);
  }

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  const hayFiltros = Boolean(q || estado || mes);

  return (
    <form
      className="mb-4 flex flex-wrap items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (temporizador.current) clearTimeout(temporizador.current);
        navegar(texto, est, m);
      }}
    >
      <input
        type="search"
        name="q"
        value={texto}
        onChange={(e) => onTexto(e.target.value)}
        placeholder="Buscar por cliente, número, trabajo, código o quien la cargó"
        className="input max-w-xs"
        autoComplete="off"
        aria-label="Buscar órdenes de trabajo"
      />
      <select
        name="estado"
        value={est}
        onChange={(e) => {
          setEst(e.target.value);
          navegar(texto, e.target.value, m);
        }}
        className="input max-w-[11rem]"
        aria-label="Estado"
      >
        <option value="">Todos los estados</option>
        {ESTADOS_OT.map((s) => (
          <option key={s} value={s}>
            {ETIQUETA_ESTADO_OT[s]}
          </option>
        ))}
      </select>
      <input
        type="month"
        name="mes"
        value={m}
        onChange={(e) => {
          setM(e.target.value);
          navegar(texto, est, e.target.value);
        }}
        className="input max-w-[11rem]"
        aria-label="Mes"
      />
      {hayFiltros && (
        <Link href="/ordenes" className="text-sm font-semibold text-brand hover:underline">
          Limpiar
        </Link>
      )}
      <span className="text-sm text-foreground/60" aria-live="polite">
        {pendiente ? "Buscando…" : ""}
      </span>
    </form>
  );
}
