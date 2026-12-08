"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

type Props = {
  q: string;
  vendedor: string;
  inactivos: boolean;
  vendedores: { id: number; nombre: string }[];
};

const ESPERA_MS = 250;

/**
 * Filtros del listado de clientes. Al tipear se actualiza la URL (con una
 * pequena espera) y el servidor vuelve a renderizar la tabla filtrada; asi la
 * busqueda, la paginacion y el enlace compartible siguen siendo los mismos.
 */
export function BuscadorClientes({ q, vendedor, inactivos, vendedores }: Props) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [texto, setTexto] = useState(q);
  const [vend, setVend] = useState(vendedor);
  const [verInactivos, setVerInactivos] = useState(inactivos);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoEnviado = useRef(q);

  // Si la URL cambia desde afuera (atras/adelante del navegador), se refleja en el campo.
  useEffect(() => {
    if (q !== ultimoEnviado.current) {
      ultimoEnviado.current = q;
      setTexto(q);
    }
  }, [q]);

  function navegar(nq: string, nv: string, ni: boolean) {
    const u = new URLSearchParams();
    const limpio = nq.trim();
    if (limpio) u.set("q", limpio);
    if (ni) u.set("inactivos", "1");
    if (nv) u.set("vendedor", nv);
    const t = u.toString();
    ultimoEnviado.current = limpio;
    startTransition(() => {
      router.replace(t ? `/clientes?${t}` : "/clientes", { scroll: false });
    });
  }

  function onTexto(valor: string) {
    setTexto(valor);
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => navegar(valor, vend, verInactivos), ESPERA_MS);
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
        navegar(texto, vend, verInactivos);
      }}
    >
      <input
        name="q"
        value={texto}
        onChange={(e) => onTexto(e.target.value)}
        placeholder="Buscar por nombre, código, CUIT, DNI o localidad"
        className="input max-w-sm"
        autoComplete="off"
        aria-label="Buscar clientes"
      />
      <select
        name="vendedor"
        value={vend}
        onChange={(e) => {
          setVend(e.target.value);
          navegar(texto, e.target.value, verInactivos);
        }}
        className="input max-w-xs"
      >
        <option value="">Todos los vendedores</option>
        <option value="ninguno">Sin vendedor</option>
        {vendedores.map((v) => (
          <option key={v.id} value={v.id}>
            {v.nombre}
          </option>
        ))}
      </select>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={verInactivos}
          onChange={(e) => {
            setVerInactivos(e.target.checked);
            navegar(texto, vend, e.target.checked);
          }}
        />
        Ver inactivos
      </label>
      <span className="text-sm text-foreground/60" aria-live="polite">
        {pendiente ? "Buscando…" : ""}
      </span>
    </form>
  );
}
