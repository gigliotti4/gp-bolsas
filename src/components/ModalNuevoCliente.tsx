"use client";

import { useActionState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Plus, X } from "lucide-react";
import { crearClienteRapido, type AltaRapidaState, type ClienteCreado } from "@/app/clientes/actions";
import { CONDICIONES_IVA } from "@/lib/facturacion";
import { CANALES_VENTA, ETIQUETA_CANAL } from "@/lib/canales";
import { BotonIcono } from "./BotonIcono";

type Props = {
  /** Lo que se habia tipeado en el buscador: precarga la razon social o el CUIT. */
  textoInicial?: string;
  /** Datos de contacto ya conocidos (p. ej. de un pedido del cotizador web). */
  datosIniciales?: { cuit?: string; telefono?: string; email?: string; contacto?: string; canal?: string };
  onCerrar: () => void;
  onCreado: (c: ClienteCreado) => void;
};

/** Si lo tipeado parece un CUIT (11 digitos), va al campo CUIT; si no, a la razon social. */
function precarga(texto: string) {
  const t = texto.trim();
  if (/^[\d\s-]+$/.test(t) && t.replace(/\D/g, "").length === 11) return { razonSocial: "", cuit: t };
  return { razonSocial: t, cuit: "" };
}

/**
 * Alta rapida de un cliente desde el cotizador. Se monta abierto y va en un
 * portal a <body> para no quedar anidado dentro del <form> del presupuesto.
 */
export function ModalNuevoCliente({ textoInicial = "", datosIniciales = {}, onCerrar, onCreado }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState<AltaRapidaState, FormData>(crearClienteRapido, undefined);
  const inicial = precarga(textoInicial);
  const err = state?.errores ?? {};

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  useEffect(() => {
    if (state?.creado) onCreado(state.creado);
  }, [state, onCreado]);

  const error = (k: string) =>
    err[k] ? (
      <span role="alert" className="text-xs font-normal text-danger">
        {err[k]}
      </span>
    ) : null;

  return createPortal(
    <dialog
      ref={ref}
      onClose={onCerrar}
      aria-labelledby="titulo-nuevo-cliente"
      className="modal m-auto w-[min(40rem,calc(100vw-2rem))] rounded-btn border border-line bg-surface p-0 text-foreground"
    >
      <form action={action} className="flex flex-col gap-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="titulo-nuevo-cliente" className="text-lg font-semibold text-strong">
            Nuevo cliente
          </h2>
          <BotonIcono icono={X} titulo="Cerrar" onClick={() => ref.current?.close()} />
        </div>
        <p className="text-sm text-foreground/70">
          Cargá lo básico para cotizar. El resto de los datos se completa después en Clientes.
        </p>

        {state?.mensaje && (
          <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
            {state.mensaje}
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="etiqueta sm:col-span-2">
            Razón social / nombre *
            <input
              name="razonSocial"
              defaultValue={inicial.razonSocial}
              required
              minLength={2}
              autoFocus
              className="input"
              aria-invalid={err.razonSocial ? true : undefined}
            />
            {error("razonSocial")}
          </label>
          <label className="etiqueta">
            CUIT / CUIL
            <input
              name="cuit"
              defaultValue={inicial.cuit || datosIniciales.cuit}
              inputMode="numeric"
              placeholder="20-12345678-9"
              className="input"
              aria-invalid={err.cuit ? true : undefined}
            />
            {error("cuit")}
          </label>
          <label className="etiqueta">
            Condición frente al IVA
            <select name="condicionIva" defaultValue="" className="input">
              <option value="">Sin indicar</option>
              {CONDICIONES_IVA.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            {error("condicionIva")}
          </label>
          <label className="etiqueta">
            Teléfono
            <input name="telefono" type="tel" className="input" defaultValue={datosIniciales.telefono} />
          </label>
          <label className="etiqueta">
            Email
            <input name="email" type="email" className="input" defaultValue={datosIniciales.email} aria-invalid={err.email ? true : undefined} />
            {error("email")}
          </label>
          <label className="etiqueta">
            Contacto
            <input name="contacto" className="input" defaultValue={datosIniciales.contacto} />
          </label>
          <label className="etiqueta">
            Canal por el que llegó
            <select name="canal" defaultValue={datosIniciales.canal ?? ""} className="input">
              <option value="">Sin indicar</option>
              {CANALES_VENTA.map((c) => (
                <option key={c} value={c}>
                  {ETIQUETA_CANAL[c]}
                </option>
              ))}
            </select>
            {error("canal")}
          </label>
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => ref.current?.close()} className="btn btn-secondary">
            <X size={16} aria-hidden="true" />
            Cancelar
          </button>
          <button type="submit" disabled={pending} className="btn btn-primary">
            <Plus size={16} aria-hidden="true" />
            {pending ? "Creando…" : "Crear cliente"}
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
