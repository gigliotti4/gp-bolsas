"use client";

import { useId, useMemo, useState } from "react";
import { coincide } from "@/lib/buscar-texto";
import type { ArticuloEditor } from "@/lib/articulos";
import { Resaltar } from "./Resaltar";

const MAX_RESULTADOS = 15;
const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });

/**
 * Buscador del catalogo de iPN: filtra mientras se escribe por codigo o
 * palabras de la descripcion (sin importar orden, mayusculas ni tildes) y
 * muestra primero los articulos del cliente elegido. Tambien busca por el
 * nombre del cliente del articulo ("falco 20x30"). Sin texto, lista los del
 * cliente. Teclado: flechas, Enter, Escape.
 */
export function BuscadorArticulo({
  articulos,
  clienteId,
  nombreCliente,
  onElegir,
}: {
  articulos: ArticuloEditor[];
  /** Cliente elegido en el presupuesto ("" si ninguno). */
  clienteId: string;
  /** Nombre del cliente de un articulo (razon social y fantasia), para buscar y mostrarlo. */
  nombreCliente?: (clienteId: number) => string | undefined;
  onElegir: (a: ArticuloEditor) => void;
}) {
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const idLista = useId();

  const delCliente = (a: ArticuloEditor) => clienteId !== "" && String(a.clienteId) === clienteId;
  const clienteDe = (a: ArticuloEditor) => (a.clienteId !== null ? nombreCliente?.(a.clienteId) : undefined);

  const { resultados, hayMas } = useMemo(() => {
    const q = texto.trim();
    const base = q === "" ? articulos.filter(delCliente) : articulos.filter((a) => coincide([a.codigo, a.descripcion, clienteDe(a)], q));
    // Los del cliente primero; dentro de cada grupo, por codigo (ya vienen ordenados).
    const ordenados = [...base.filter(delCliente), ...base.filter((a) => !delCliente(a))];
    return { resultados: ordenados.slice(0, MAX_RESULTADOS), hayMas: ordenados.length > MAX_RESULTADOS };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- delCliente y clienteDe dependen de clienteId y nombreCliente
  }, [articulos, texto, clienteId, nombreCliente]);

  function elegir(a: ArticuloEditor) {
    onElegir(a);
    setTexto("");
    setAbierto(false);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAbierto(true);
      setActivo((i) => Math.min(i + 1, Math.max(0, resultados.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActivo((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter") {
      // Enter nunca envia el presupuesto desde aca.
      e.preventDefault();
      if (abierto && resultados[activo]) elegir(resultados[activo]);
    } else if (e.key === "Escape") {
      setAbierto(false);
    }
  }

  const mostrarLista = abierto && (texto.trim() !== "" || resultados.length > 0);

  return (
    <div className="relative w-full max-w-2xl">
      <input
        value={texto}
        onChange={(e) => {
          setTexto(e.target.value);
          setAbierto(true);
          setActivo(0);
        }}
        onFocus={() => setAbierto(true)}
        onBlur={() => setAbierto(false)}
        onKeyDown={onKeyDown}
        placeholder={clienteId !== "" ? "Escribí código o palabras de la descripción (ej.: 20x30 cristal)…" : "Escribí cliente, código o descripción (ej.: falco 20x30)…"}
        className="input"
        autoComplete="off"
        role="combobox"
        aria-expanded={mostrarLista}
        aria-controls={idLista}
        aria-autocomplete="list"
      />
      {mostrarLista && (
        <ul id={idLista} role="listbox" className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-btn border border-line bg-background shadow-lg">
          {resultados.length === 0 ? (
            <li className="px-3 py-2 text-sm text-foreground/60">Ningún artículo coincide.</li>
          ) : (
            resultados.map((a, i) => (
              <li
                key={a.id}
                role="option"
                aria-selected={i === activo}
                onMouseDown={(e) => {
                  e.preventDefault(); // que no se dispare el blur antes del click
                  elegir(a);
                }}
                onMouseEnter={() => setActivo(i)}
                className={`cursor-pointer px-3 py-2 text-sm ${i === activo ? "bg-tint" : ""}`}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-strong">
                    <Resaltar texto={a.codigo} q={texto} />
                    {delCliente(a) && <span className="ml-2 text-xs font-normal text-brand">del cliente</span>}
                  </span>
                  {a.precioLista != null && <span className="text-xs text-foreground/70">{peso.format(a.precioLista)}</span>}
                </div>
                <div className="text-xs text-foreground/70">
                  <Resaltar texto={a.descripcion} q={texto} />
                  {!delCliente(a) && clienteDe(a) && (
                    <span className="block">
                      Cliente: <Resaltar texto={clienteDe(a)!} q={texto} />
                    </span>
                  )}
                </div>
              </li>
            ))
          )}
          {hayMas && <li className="px-3 py-1 text-xs text-foreground/50">Seguí escribiendo para afinar…</li>}
        </ul>
      )}
    </div>
  );
}
