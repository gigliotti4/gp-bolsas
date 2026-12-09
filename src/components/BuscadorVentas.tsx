"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

export type FiltrosBuscadorVentas = {
  q: string;
  tipo: string;
  cuenta: string;
  desde: string;
  hasta: string;
  /** Se conserva al filtrar (viene de la ficha del cliente) y no se edita aca. */
  cliente: string;
};

type Props = {
  filtros: FiltrosBuscadorVentas;
  tipos: { valor: string; etiqueta: string }[];
};

const ESPERA_MS = 250;

function urlDeFiltros(f: FiltrosBuscadorVentas) {
  const u = new URLSearchParams();
  const q = f.q.trim();
  if (q) u.set("q", q);
  if (f.tipo) u.set("tipo", f.tipo);
  if (f.cuenta) u.set("cuenta", f.cuenta);
  if (f.desde) u.set("desde", f.desde);
  if (f.hasta) u.set("hasta", f.hasta);
  if (f.cliente) u.set("cliente", f.cliente);
  const t = u.toString();
  return t ? `/ventas?${t}` : "/ventas";
}

/**
 * Filtros del historial de ventas, como `BuscadorClientes`: el texto actualiza
 * la URL al tipear (con una pequena espera) y los selectores y meses al
 * cambiar; el servidor vuelve a calcular la tabla y los totales. Un filtro
 * nuevo vuelve a la pagina 1.
 */
export function BuscadorVentas({ filtros, tipos }: Props) {
  const router = useRouter();
  const [pendiente, startTransition] = useTransition();
  const [f, setF] = useState(filtros);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ultimoEnviado = useRef(filtros.q);

  // Si la URL cambia desde afuera (atras/adelante del navegador), se refleja en el campo.
  useEffect(() => {
    if (filtros.q !== ultimoEnviado.current) {
      ultimoEnviado.current = filtros.q;
      setF((prev) => ({ ...prev, q: filtros.q }));
    }
  }, [filtros.q]);

  function navegar(nuevo: FiltrosBuscadorVentas) {
    ultimoEnviado.current = nuevo.q.trim();
    startTransition(() => {
      router.replace(urlDeFiltros(nuevo), { scroll: false });
    });
  }

  function cambiar(campo: keyof FiltrosBuscadorVentas, valor: string) {
    const nuevo = { ...f, [campo]: valor };
    setF(nuevo);
    if (temporizador.current) clearTimeout(temporizador.current);
    if (campo === "q") temporizador.current = setTimeout(() => navegar(nuevo), ESPERA_MS);
    else navegar(nuevo);
  }

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  const hayFiltros = !!(f.q.trim() || f.tipo || f.cuenta || f.desde || f.hasta || f.cliente);

  return (
    <form
      className="mb-4 flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (temporizador.current) clearTimeout(temporizador.current);
        navegar(f);
      }}
    >
      <label className="grid gap-1 text-xs">
        Buscar
        <input
          name="q"
          value={f.q}
          onChange={(e) => cambiar("q", e.target.value)}
          placeholder="Cliente, CUIT, número, vendedor o artículo"
          className="input w-72"
          autoComplete="off"
        />
      </label>
      <label className="grid gap-1 text-xs">
        Tipo
        <select name="tipo" value={f.tipo} onChange={(e) => cambiar("tipo", e.target.value)} className="input w-52">
          <option value="">Todos</option>
          {tipos.map((t) => (
            <option key={t.valor} value={t.valor}>
              {t.etiqueta}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1 text-xs">
        Cuenta
        <select name="cuenta" value={f.cuenta} onChange={(e) => cambiar("cuenta", e.target.value)} className="input w-56">
          <option value="">Todas</option>
          <option value="A">A · facturas y notas con letra</option>
          <option value="B">B · remitos y notas internas</option>
        </select>
      </label>
      <label className="grid gap-1 text-xs">
        Desde
        <input type="month" name="desde" value={f.desde} onChange={(e) => cambiar("desde", e.target.value)} className="input w-40" />
      </label>
      <label className="grid gap-1 text-xs">
        Hasta
        <input type="month" name="hasta" value={f.hasta} onChange={(e) => cambiar("hasta", e.target.value)} className="input w-40" />
      </label>
      {hayFiltros && (
        <button
          type="button"
          onClick={() => {
            if (temporizador.current) clearTimeout(temporizador.current);
            const vacio = { q: "", tipo: "", cuenta: "", desde: "", hasta: "", cliente: "" };
            setF(vacio);
            navegar(vacio);
          }}
          className="pb-2 text-sm font-semibold text-brand hover:underline"
        >
          Limpiar
        </button>
      )}
      <span className="pb-2 text-sm text-foreground/60" aria-live="polite">
        {pendiente ? "Buscando…" : ""}
      </span>
    </form>
  );
}
