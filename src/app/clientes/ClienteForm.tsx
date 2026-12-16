"use client";

import Link from "next/link";
import { useActionState } from "react";
import { CONDICIONES_IVA, type Cliente } from "@/db/schema";
import { SECCIONES, TIPOS_DOCUMENTO, valorFormulario, type Campo } from "@/lib/clientes-campos";
import { CANALES_VENTA, ETIQUETA_CANAL } from "@/lib/comisiones";
import { guardarCliente, type ClienteState } from "./actions";

type Props = {
  cliente?: Cliente;
  vendedores: { id: number; nombre: string; activo: boolean }[];
  /** Sin permiso de edicion: se ve la ficha, sin guardar. */
  soloLectura?: boolean;
  /** Sin "clientes.vendedor": el vendedor asignado se ve pero no se cambia (el servidor lo ignora igual). */
  vendedorFijo?: boolean;
  /** Vendedor que se muestra en un cliente nuevo cuando no se puede elegir: el del usuario. */
  vendedorInicial?: number | null;
};

export function ClienteForm({ cliente, vendedores, soloLectura = false, vendedorFijo = false, vendedorInicial = null }: Props) {
  const [state, action, pending] = useActionState<ClienteState, FormData>(guardarCliente, undefined);
  const err = state?.errores ?? {};
  // Tras un error se conservan los valores tipeados; si no, los del cliente.
  const v = (c: Campo) => state?.valores?.[c.k] ?? valorFormulario(c, cliente);

  function control(c: Campo) {
    const comun = {
      name: c.k,
      defaultValue: v(c),
      "aria-invalid": err[c.k] ? true : undefined,
      className: "input",
    } as const;
    switch (c.tipo) {
      case "area":
        return <textarea {...comun} rows={3} />;
      case "iva":
        return (
          <select {...comun}>
            <option value="">Sin definir</option>
            {CONDICIONES_IVA.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        );
      case "canal":
        return (
          <select {...comun}>
            <option value="">Sin definir</option>
            {CANALES_VENTA.map((o) => (
              <option key={o} value={o}>
                {ETIQUETA_CANAL[o]}
              </option>
            ))}
          </select>
        );
      case "documento":
        return (
          <select {...comun}>
            <option value="">—</option>
            {TIPOS_DOCUMENTO.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>
        );
      case "vendedor":
        return (
          <select
            {...comun}
            defaultValue={!cliente && vendedorFijo ? String(vendedorInicial ?? "") : comun.defaultValue}
            disabled={vendedorFijo}
            title={vendedorFijo ? "Solo el administrador cambia el vendedor asignado" : undefined}
          >
            <option value="">Sin asignar</option>
            {vendedores
              .filter((o) => o.activo || String(o.id) === v(c))
              .map((o) => (
                <option key={o.id} value={o.id}>
                  {o.nombre}
                </option>
              ))}
          </select>
        );
      case "fecha":
        return <input {...comun} type="date" />;
      case "email":
        return <input {...comun} type="email" />;
      case "tel":
        return <input {...comun} type="tel" />;
      case "cuit":
        return <input {...comun} placeholder="30-12345678-1" inputMode="numeric" />;
      case "numero":
      case "pct":
      case "entero":
        return <input {...comun} inputMode="decimal" />;
      default:
        return <input {...comun} required={c.requerido} />;
    }
  }

  return (
    <form action={action} className="flex max-w-4xl flex-col gap-8">
      {cliente && <input type="hidden" name="id" value={cliente.id} />}
      {SECCIONES.map((s) => (
        <fieldset key={s.titulo} disabled={soloLectura} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <legend className="mb-2 text-lg font-semibold text-strong">{s.titulo}</legend>
          {s.campos.map((c) =>
            c.tipo === "bool" ? (
              <label key={c.k} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name={c.k} defaultChecked={v(c) === "on"} />
                {c.etiqueta}
              </label>
            ) : (
              <label key={c.k} className={"etiqueta" + (c.ancho ? " sm:col-span-2" : "")}>
                {c.etiqueta}
                {control(c)}
                {err[c.k] && <span className="error-campo">{err[c.k]}</span>}
              </label>
            ),
          )}
        </fieldset>
      ))}

      {Object.keys(err).length > 0 && (
        <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
          Revisá los campos marcados.
        </p>
      )}

      <div className="flex gap-3">
        {!soloLectura && (
          <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
            {pending ? "Guardando…" : cliente ? "Guardar cambios" : "Crear cliente"}
          </button>
        )}
        <Link href="/clientes" className="btn btn-secondary">
          {soloLectura ? "Volver" : "Cancelar"}
        </Link>
      </div>
    </form>
  );
}
