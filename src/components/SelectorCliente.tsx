"use client";

import { useId, useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { coincide } from "@/lib/buscar-texto";
import { BotonIcono } from "./BotonIcono";
import { Resaltar } from "./Resaltar";

export type ClienteBuscable = {
  id: number;
  razonSocial: string;
  cuit: string | null;
  codigo?: string | null;
  nombreFantasia?: string | null;
};

type Props = {
  clientes: ClienteBuscable[];
  /** id del cliente elegido como texto, o "" si no hay. */
  value: string;
  onChange: (id: string) => void;
  required?: boolean;
  /** Si viene, muestra un "+" para dar de alta un cliente; recibe lo tipeado. */
  onNuevo?: (textoBuscado: string) => void;
};

const MAX_RESULTADOS = 10;

function etiqueta(c: ClienteBuscable) {
  return c.cuit ? `${c.razonSocial} · ${c.cuit}` : c.razonSocial;
}

/**
 * Buscador con autocompletar para elegir un cliente: se tipea y se filtra
 * entre los clientes ya cargados (nombre, fantasia, codigo o CUIT), con
 * teclado (flechas, Enter, Escape) y mouse.
 */
export function SelectorCliente({ clientes, value, onChange, required, onNuevo }: Props) {
  const elegido = useMemo(() => clientes.find((c) => String(c.id) === value) ?? null, [clientes, value]);
  const [texto, setTexto] = useState(elegido ? etiqueta(elegido) : "");
  const [abierto, setAbierto] = useState(false);
  const [activo, setActivo] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const idLista = useId();

  const resultados = useMemo(() => {
    if (elegido) return [];
    const q = texto.trim();
    const filtrados = clientes.filter((c) =>
      coincide([c.razonSocial, c.nombreFantasia, c.codigo, c.cuit, c.cuit?.replace(/\D/g, "")], q),
    );
    return filtrados.slice(0, MAX_RESULTADOS);
  }, [clientes, texto, elegido]);

  function elegir(c: ClienteBuscable) {
    onChange(String(c.id));
    setTexto(etiqueta(c));
    setAbierto(false);
  }

  function limpiar() {
    onChange("");
    setTexto("");
    setAbierto(true);
    setActivo(0);
    inputRef.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (elegido) {
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        limpiar();
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setAbierto(true);
      setActivo((a) => Math.min(a + 1, Math.max(0, resultados.length - 1)));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActivo((a) => Math.max(a - 1, 0));
    } else if (e.key === "Enter") {
      if (abierto && resultados[activo]) {
        e.preventDefault();
        elegir(resultados[activo]);
      }
    } else if (e.key === "Escape") {
      setAbierto(false);
    }
  }

  const mostrarLista = abierto && !elegido;

  return (
    <div className="relative">
      <div className="flex items-center gap-1">
        <input
          ref={inputRef}
          value={texto}
          onChange={(e) => {
            if (elegido) onChange("");
            setTexto(e.target.value);
            setAbierto(true);
            setActivo(0);
          }}
          onFocus={() => setAbierto(true)}
          onBlur={() => setAbierto(false)}
          onKeyDown={onKeyDown}
          placeholder="Escribí nombre, código o CUIT…"
          className={`input ${elegido ? "font-semibold text-strong" : ""}`}
          autoComplete="off"
          role="combobox"
          aria-expanded={mostrarLista}
          aria-controls={idLista}
          aria-autocomplete="list"
          required={required}
        />
        {elegido && (
          <button
            type="button"
            onClick={limpiar}
            className="btn btn-secondary px-2"
            aria-label="Cambiar cliente"
            title="Cambiar cliente"
          >
            ×
          </button>
        )}
        {onNuevo && <BotonIcono icono={Plus} titulo="Nuevo cliente" tono="brand" onClick={() => onNuevo(elegido ? "" : texto)} />}
      </div>
      {mostrarLista && (
        <ul
          id={idLista}
          role="listbox"
          className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-btn border border-line bg-background shadow-lg"
        >
          {resultados.length === 0 ? (
            <li className="px-3 py-2 text-sm text-foreground/60">
              Ningún cliente coincide.
              {onNuevo && texto.trim() !== "" && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setAbierto(false);
                    onNuevo(texto);
                  }}
                  className="ml-2 font-semibold text-brand hover:underline"
                >
                  Crear «{texto.trim()}»
                </button>
              )}
            </li>
          ) : (
            resultados.map((c, i) => (
              <li
                key={c.id}
                role="option"
                aria-selected={i === activo}
                onMouseDown={(e) => {
                  e.preventDefault(); // que no se dispare el blur antes del click
                  elegir(c);
                }}
                onMouseEnter={() => setActivo(i)}
                className={`cursor-pointer px-3 py-2 text-sm ${i === activo ? "bg-tint" : ""}`}
              >
                <div className="font-semibold text-strong">
                  <Resaltar texto={c.razonSocial} q={texto} />
                  {c.codigo && (
                    <span className="ml-2 text-xs font-normal text-foreground/60">
                      #<Resaltar texto={c.codigo} q={texto} />
                    </span>
                  )}
                </div>
                {(c.nombreFantasia || c.cuit) && (
                  <div className="text-xs text-foreground/70">
                    {c.nombreFantasia && <Resaltar texto={c.nombreFantasia} q={texto} />}
                    {c.nombreFantasia && c.cuit && " · "}
                    {c.cuit && <Resaltar texto={c.cuit} q={texto} />}
                  </div>
                )}
              </li>
            ))
          )}
          {clientes.length > MAX_RESULTADOS && resultados.length === MAX_RESULTADOS && (
            <li className="px-3 py-1 text-xs text-foreground/50">Seguí escribiendo para afinar…</li>
          )}
        </ul>
      )}
    </div>
  );
}
