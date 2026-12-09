"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

type Props = {
  q: string;
  categoria: string;
  categorias: { id: number; nombre: string }[];
};

const ESPERA_MS = 250;

/**
 * Filtros del catalogo de articulos, igual que `BuscadorClientes`: al tipear se
 * actualiza la URL (con una pequena espera) y el servidor vuelve a renderizar
 * la tabla filtrada por codigo, descripcion, cliente, categoria o marca. Un
 * filtro nuevo vuelve a la pagina 1.
 */
export function BuscadorArticulos({ q, categoria, categorias }: Props) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [texto, setTexto] = useState(q);
  const [cat, setCat] = useState(categoria);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoEnviado = useRef(q);

  // Si la URL cambia desde afuera (atras/adelante del navegador), se refleja en el campo.
  useEffect(() => {
    if (q !== ultimoEnviado.current) {
      ultimoEnviado.current = q;
      setTexto(q);
    }
  }, [q]);

  function navegar(nq: string, nc: string) {
    const u = new URLSearchParams();
    const limpio = nq.trim();
    if (limpio) u.set("q", limpio);
    if (nc) u.set("categoria", nc);
    const t = u.toString();
    ultimoEnviado.current = limpio;
    startTransition(() => {
      router.replace(t ? `/articulos?${t}` : "/articulos", { scroll: false });
    });
  }

  function onTexto(valor: string) {
    setTexto(valor);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => navegar(valor, cat), ESPERA_MS);
  }

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  return (
    <form
      className="flex min-w-0 flex-1 flex-wrap items-center gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (temporizador.current) clearTimeout(temporizador.current);
        navegar(texto, cat);
      }}
    >
      <input
        name="q"
        value={texto}
        onChange={(e) => onTexto(e.target.value)}
        placeholder="Buscar por código, descripción, cliente o categoría"
        className="input max-w-sm"
        autoComplete="off"
        aria-label="Buscar artículos"
      />
      <select
        name="categoria"
        value={cat}
        onChange={(e) => {
          setCat(e.target.value);
          navegar(texto, e.target.value);
        }}
        className="input max-w-[14rem]"
        aria-label="Categoría"
      >
        <option value="">Todas las categorías</option>
        {categorias.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nombre}
          </option>
        ))}
      </select>
      <span className="text-sm text-foreground/60" aria-live="polite">
        {pendiente ? "Buscando…" : ""}
      </span>
    </form>
  );
}
