"use client";

import { useActionState, useState } from "react";
import { Receipt } from "lucide-react";
import { BotonBorrar } from "@/components/BotonBorrar";
import type { ComprobanteConUsuario } from "@/lib/comprobantes";
import {
  ALICUOTAS_IVA,
  ETIQUETA_ALICUOTA,
  ETIQUETA_TIPO_COMPROBANTE,
  TIPOS_COMPROBANTE,
  calcularImportes,
  esNotaCredito,
  formatearNumeroComprobante,
  numeroDeTexto,
  type BorradorFactura,
} from "@/lib/facturacion";
import {
  eliminarComprobante,
  registrarComprobante,
  type ComprobanteState,
} from "../actions";

const peso = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
});
const fechaCorta = (iso: string) => {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
};

/**
 * Facturacion del presupuesto aceptado: lo ya registrado y el formulario para
 * cargar la factura (o nota de credito) que emitio iPN/ARCA, precargado con el
 * borrador que arma el servidor. IVA y total se muestran en vivo.
 */
export function PanelFacturacion({
  presupuestoId,
  borrador,
  comprobantes,
  puntoVentaInicial,
  hoy,
}: {
  presupuestoId: number;
  borrador: BorradorFactura;
  comprobantes: ComprobanteConUsuario[];
  puntoVentaInicial: number;
  hoy: string;
}) {
  const [estado, accion, pendiente] = useActionState<
    ComprobanteState,
    FormData
  >(registrarComprobante, undefined);

  return (
    <section className="flex flex-col gap-4 rounded-btn border border-line p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">
        Facturación
      </p>

      {comprobantes.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-3 py-2">Comprobante</th>
                <th className="px-3 py-2">Fecha</th>
                <th className="px-3 py-2 text-right">Neto</th>
                <th className="px-3 py-2 text-right">IVA</th>
                <th className="px-3 py-2 text-right">Total</th>
                <th className="px-3 py-2">CAE</th>
                <th className="px-3 py-2">Detalle</th>
                <th className="px-3 py-2"></th>
              </tr>
            </thead>
            <tbody>
              {comprobantes.map((c) => (
                <tr
                  key={c.id}
                  className={`border-t border-line ${esNotaCredito(c.tipo) ? "text-danger" : ""}`}
                >
                  <td className="px-3 py-2 font-semibold text-strong">
                    {ETIQUETA_TIPO_COMPROBANTE[c.tipo]}{" "}
                    {formatearNumeroComprobante(c.puntoVenta, c.numero)}
                  </td>
                  <td className="px-3 py-2">{fechaCorta(c.fecha)}</td>
                  <td className="px-3 py-2 text-right">
                    {peso.format(c.neto)}
                  </td>
                  <td className="px-3 py-2 text-right">{peso.format(c.iva)}</td>
                  <td className="px-3 py-2 text-right font-semibold">
                    {peso.format(c.total)}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {c.cae
                      ? `${c.cae}${c.caeVence ? ` · vence ${fechaCorta(c.caeVence)}` : ""}`
                      : "—"}
                  </td>
                  <td className="px-3 py-2 text-xs">
                    {c.detalle ?? "—"}
                    <span className="block text-foreground/70">
                      {c.usuario}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <BotonBorrar
                      action={eliminarComprobante}
                      id={c.id}
                      titulo="Borrar este registro (no anula la factura)"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {borrador.avisos.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-btn aviso-atencion px-4 py-3 text-sm">
          {borrador.avisos.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}

      <Formulario
        key={`${estado?.ok ?? ""}-${comprobantes.length}`}
        presupuestoId={presupuestoId}
        borrador={borrador}
        puntoVentaInicial={puntoVentaInicial}
        hoy={hoy}
        accion={accion}
        pendiente={pendiente}
        estado={estado}
      />
    </section>
  );
}

/** Separado para que el `key` lo reinicie con el borrador nuevo tras registrar. */
function Formulario({
  presupuestoId,
  borrador,
  puntoVentaInicial,
  hoy,
  accion,
  pendiente,
  estado,
}: {
  presupuestoId: number;
  borrador: BorradorFactura;
  puntoVentaInicial: number;
  hoy: string;
  accion: (formData: FormData) => void;
  pendiente: boolean;
  estado: ComprobanteState;
}) {
  const [neto, setNeto] = useState(
    borrador.neto > 0 ? String(borrador.neto).replace(".", ",") : "",
  );
  const [alicuota, setAlicuota] = useState(String(borrador.alicuota));
  const n = numeroDeTexto(neto);
  const importes =
    n !== null && !Number.isNaN(n)
      ? calcularImportes(n, Number(alicuota))
      : null;

  return (
    <form action={accion} className="grid grid-cols-2 gap-3 md:grid-cols-4">
      <input type="hidden" name="presupuestoId" value={presupuestoId} />
      <p className="col-span-2 text-sm md:col-span-4">
        <span className="font-semibold text-strong">
          Registrar comprobante emitido en iPN / ARCA.
        </span>{" "}
        Precargado con lo que falta facturar.
      </p>
      <label className="etiqueta">
        Tipo
        <select
          name="tipo"
          defaultValue={borrador.tipo ?? ""}
          required
          className="input"
        >
          <option value="" disabled>
            Elegir…
          </option>
          {TIPOS_COMPROBANTE.map((t) => (
            <option key={t} value={t}>
              {ETIQUETA_TIPO_COMPROBANTE[t]}
            </option>
          ))}
        </select>
      </label>
      <label className="etiqueta">
        Punto de venta
        <input
          name="puntoVenta"
          inputMode="numeric"
          defaultValue={puntoVentaInicial}
          required
          className="input"
        />
      </label>
      <label className="etiqueta">
        Número
        <input
          name="numero"
          inputMode="numeric"
          required
          placeholder="1234 o 0003-00001234"
          className="input"
        />
      </label>
      <label className="etiqueta">
        Fecha
        <input
          type="date"
          name="fecha"
          defaultValue={hoy}
          required
          className="input"
        />
      </label>
      <label className="etiqueta">
        Neto (sin IVA)
        <input
          name="neto"
          inputMode="decimal"
          value={neto}
          onChange={(e) => setNeto(e.target.value)}
          required
          className="input"
        />
      </label>
      <label className="etiqueta">
        IVA
        <select
          name="alicuota"
          value={alicuota}
          onChange={(e) => setAlicuota(e.target.value)}
          className="input"
        >
          {ALICUOTAS_IVA.map((a) => (
            <option key={a} value={String(a)}>
              {ETIQUETA_ALICUOTA[String(a)]}
            </option>
          ))}
        </select>
      </label>
      <div className="col-span-2 flex flex-col justify-end text-sm">
        {importes ? (
          <p>
            IVA{" "}
            <span className="font-semibold text-strong">
              {peso.format(importes.iva)}
            </span>{" "}
            · Total{" "}
            <span className="font-semibold text-brand">
              {peso.format(importes.total)}
            </span>
          </p>
        ) : (
          <p className="text-foreground/70">
            Ingresá el neto para ver IVA y total.
          </p>
        )}
      </div>
      <label className="etiqueta">
        CAE (opcional)
        <input
          name="cae"
          inputMode="numeric"
          maxLength={14}
          placeholder="14 dígitos"
          className="input"
        />
      </label>
      <label className="etiqueta">
        Vence CAE
        <input type="date" name="caeVence" className="input" />
      </label>
      <label className="etiqueta col-span-2">
        Detalle (opcional)
        <input
          name="detalle"
          maxLength={200}
          placeholder="Anticipo 50 %, saldo, etc."
          className="input"
        />
      </label>
      <div className="col-span-2 flex flex-wrap items-center gap-3 md:col-span-4">
        <button
          type="submit"
          disabled={pendiente}
          className="btn btn-primary disabled:opacity-60"
        >
          <Receipt size={18} aria-hidden="true" /> Registrar comprobante
        </button>
        {estado?.error && (
          <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
            {estado.error}
          </p>
        )}
        {estado?.ok && (
          <p className="text-sm font-semibold text-brand">{estado.ok}</p>
        )}
      </div>
    </form>
  );
}
