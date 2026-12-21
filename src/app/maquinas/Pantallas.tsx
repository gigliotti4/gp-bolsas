"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { Check, Copy, ExternalLink, Plus, RefreshCw, Trash2 } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";
import { ETIQUETA_SECTOR, SECTORES, type Sector } from "@/lib/ot/opciones";
import { formatearCodigo } from "@/lib/pantalla";
import { cambiarCodigoPantalla, crearPantalla, quitarPantalla, type PantallaState } from "./actions";

export type PantallaFila = {
  id: number;
  nombre: string;
  sector: Sector;
  codigo: string;
  /** "Conectada", "Última vez 18/12 14:05" o "Nunca se conectó". */
  conexion: string;
  conectada: boolean;
};

// El enlace completo depende de donde se abre el sistema (produccion, pruebas o local).
const sinOrigen = () => "";
const suscribirNada = () => () => {};
const origenActual = () => window.location.origin;

export function FilaPantalla({ p }: { p: PantallaFila }) {
  const origen = useSyncExternalStore(suscribirNada, origenActual, sinOrigen);
  const [copiado, setCopiado] = useState(false);
  const ruta = `/tv/${p.codigo}`;
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`${origen}${ruta}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Sin permiso para el portapapeles: el enlace igual se ve en la fila.
    }
  };
  return (
    <tr className="border-t border-line align-middle">
      <td className="px-3 py-2 font-semibold text-strong">{p.nombre}</td>
      <td className="px-3 py-2">{ETIQUETA_SECTOR[p.sector]}</td>
      <td className="px-3 py-2 font-mono text-base font-bold tracking-wider text-strong">{formatearCodigo(p.codigo)}</td>
      <td className="px-3 py-2">
        <span className="break-all text-xs">
          {origen}
          {ruta}
        </span>
      </td>
      <td className={`px-3 py-2 ${p.conectada ? "font-semibold text-brand" : ""}`}>{p.conexion}</td>
      <td className="px-3 py-2">
        <div className="flex items-center justify-end gap-1">
          <BotonIcono icono={copiado ? Check : Copy} titulo={copiado ? "Enlace copiado" : `Copiar el enlace de ${p.nombre}`} onClick={copiar} tono={copiado ? "brand" : "normal"} />
          <BotonIcono icono={ExternalLink} titulo={`Ver ${p.nombre}`} href={ruta} target="_blank" rel="noopener" />
          <form
            action={cambiarCodigoPantalla}
            onSubmit={(e) => {
              if (!confirm(`¿Darle un código nuevo a ${p.nombre}? La tele que la muestra deja de verla hasta que le cargues el código nuevo.`)) e.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={p.id} />
            <BotonIcono type="submit" icono={RefreshCw} titulo={`Código nuevo para ${p.nombre}`} />
          </form>
          <form
            action={quitarPantalla}
            onSubmit={(e) => {
              if (!confirm(`¿Quitar ${p.nombre}? La tele deja de mostrarla.`)) e.preventDefault();
            }}
          >
            <input type="hidden" name="id" value={p.id} />
            <BotonIcono type="submit" icono={Trash2} titulo={`Quitar ${p.nombre}`} tono="peligro" />
          </form>
        </div>
      </td>
    </tr>
  );
}

export function NuevaPantallaForm() {
  const [state, action, pending] = useActionState<PantallaState, FormData>(crearPantalla, undefined);
  return (
    <form action={action} key={state?.ok} className="flex max-w-3xl flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <label className="etiqueta">
          Sector
          <select name="sector" required defaultValue="" className="input">
            <option value="" disabled>
              Elegí…
            </option>
            {SECTORES.map((s) => (
              <option key={s} value={s}>
                {ETIQUETA_SECTOR[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="etiqueta sm:col-span-2">
          Nombre
          <input name="nombre" maxLength={60} className="input" placeholder="Ej.: TV Extrusión (si lo dejás vacío se llama así)" />
        </label>
      </div>
      {state?.error && (
        <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="rounded-btn bg-tint px-3 py-2 text-sm text-brand">
          {state.ok}
        </p>
      )}
      <div>
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          <Plus size={18} aria-hidden="true" /> {pending ? "Creando…" : "Agregar pantalla"}
        </button>
      </div>
    </form>
  );
}
