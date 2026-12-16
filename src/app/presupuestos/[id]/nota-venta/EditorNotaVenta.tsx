"use client";

import { useActionState, useState } from "react";
import { ArrowDownToLine, FileCheck, Plus, Save, X } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";
import {
  CONDICIONES_ENTREGA_NV,
  CONDICIONES_VENTA_NV,
  datosClienteNvSchema,
  numeroDeTextoNv,
  subtotalRenglon,
  type CampoClienteNv,
  type RenglonBorrador,
} from "@/lib/nota-venta";
import { CONDICIONES_IVA } from "@/lib/facturacion";
import { TIPOS_DOCUMENTO } from "@/lib/cuit";
import { crearNotaVenta, editarNotaVenta, type NotaVentaState } from "@/app/notas-venta/actions";

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const numeroAr = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 4 }).format(n);

type Renglon = {
  key: number;
  incluir: boolean;
  presupuestoItemId: number | null;
  codigo: string;
  descripcion: string;
  cantidad: string;
  unidad: "Unid" | "Kg";
  precio: string;
  /** Codigo con que llego precargado y si ese articulo es nuevo, para el aviso del renglon. */
  codigoOriginal: string;
  articuloNuevo: boolean;
  precioPresupuesto: number | null;
};

/** Datos para modificar una nota ya emitida (mismo numero). */
export type EdicionNota = {
  notaId: number;
  condicionEntrega: string;
  observaciones: string;
  /** Cantidad segun la OT de cada item (remitido o producido), por presupuestoItemId. */
  sugerencias: Record<number, { cantidad: number; texto: string }>;
};

/**
 * Formulario de la nota de venta, precargado desde el presupuesto: se puede
 * ajustar cantidad y precio (p. ej. redondear 7,63 a 8), sacar renglones o
 * agregar uno suelto. El servidor vuelve a validar y calcula los importes.
 * Con `edicion` modifica una nota emitida: sin datos del cliente y con el
 * codigo de articulo de los items fijo.
 */
export function EditorNotaVenta({
  presupuestoId,
  renglones,
  condicionVenta,
  hoy,
  conFactura,
  cliente: clienteInicial,
  numeroClienteNuevo = null,
  edicion,
}: {
  presupuestoId: number;
  renglones: RenglonBorrador[];
  condicionVenta: string;
  hoy: string;
  /** Con factura se piden CUIT y condicion frente al IVA; sin factura, el documento. */
  conFactura: boolean;
  /** Datos actuales de la ficha del cliente; al emitir se guardan los que se completen. */
  cliente: Record<CampoClienteNv, string>;
  /** Numero que se le asigna al cliente al emitir si no tenia ("637"), o null. */
  numeroClienteNuevo?: string | null;
  edicion?: EdicionNota;
}) {
  const [state, action, pendiente] = useActionState<NotaVentaState, FormData>(edicion ? editarNotaVenta : crearNotaVenta, undefined);
  // Al modificar, `hoy` es la fecha de la nota.
  const [fecha, setFecha] = useState(hoy);
  const [condVenta, setCondVenta] = useState(condicionVenta);
  const [condEntrega, setCondEntrega] = useState<string>(edicion?.condicionEntrega ?? CONDICIONES_ENTREGA_NV[0]);
  const [observaciones, setObservaciones] = useState(edicion?.observaciones ?? "Cantidades mas/menos");
  const [cliente, setCliente] = useState(clienteInicial);
  const campo = (k: CampoClienteNv, v: string) => setCliente((prev) => ({ ...prev, [k]: v }));
  // Avisos en vivo con el mismo schema que usa el servidor; los vacios los marca el navegador (required).
  const validacion = datosClienteNvSchema(conFactura).safeParse(cliente);
  const errorDe = (k: CampoClienteNv) =>
    cliente[k].trim() === "" || validacion.success ? null : (validacion.error.issues.find((i) => i.path[0] === k)?.message ?? null);
  const [filas, setFilas] = useState<Renglon[]>(() =>
    renglones.map((r, i) => ({
      key: i,
      incluir: r.incluir ?? true,
      presupuestoItemId: r.presupuestoItemId,
      codigo: r.codigo,
      descripcion: r.descripcion,
      cantidad: r.cantidad === null ? "" : numeroAr(r.cantidad),
      unidad: r.unidad,
      precio: numeroAr(r.precio),
      codigoOriginal: r.codigo,
      articuloNuevo: r.articuloNuevo ?? false,
      precioPresupuesto: r.precioPresupuesto ?? null,
    })),
  );

  const cambiar = (key: number, cambio: Partial<Renglon>) => setFilas((prev) => prev.map((f) => (f.key === key ? { ...f, ...cambio } : f)));
  const agregar = () =>
    setFilas((prev) => [
      ...prev,
      {
        key: Math.max(-1, ...prev.map((f) => f.key)) + 1,
        incluir: true,
        presupuestoItemId: null,
        codigo: "",
        descripcion: "",
        cantidad: "",
        unidad: "Unid",
        precio: "",
        codigoOriginal: "",
        articuloNuevo: false,
        precioPresupuesto: null,
      },
    ]);
  const quitar = (key: number) => setFilas((prev) => prev.filter((f) => f.key !== key));

  const incluidas = filas.filter((f) => f.incluir);
  /** Lo remitido o producido en la OT del item, si difiere de lo escrito. */
  const sugerencia = (f: Renglon) => {
    const s = f.presupuestoItemId !== null ? edicion?.sugerencias[f.presupuestoItemId] : undefined;
    return s && numeroDeTextoNv(f.cantidad) !== s.cantidad ? s : null;
  };
  const subtotal = (f: Renglon) => {
    const c = numeroDeTextoNv(f.cantidad);
    const p = numeroDeTextoNv(f.precio);
    return Number.isFinite(c) && Number.isFinite(p) ? subtotalRenglon(c, p) : null;
  };
  const total = incluidas.reduce((acc, f) => acc + (subtotal(f) ?? 0), 0);

  const comun = {
    fecha,
    condicionVenta: condVenta,
    condicionEntrega: condEntrega,
    observaciones,
    renglones: incluidas.map((f) => ({
      presupuestoItemId: f.presupuestoItemId,
      codigo: f.codigo,
      descripcion: f.descripcion,
      cantidad: f.cantidad,
      unidad: f.unidad,
      precio: f.precio,
    })),
  };
  const payloadJson = JSON.stringify(edicion ? { notaId: edicion.notaId, ...comun } : { presupuestoId, ...comun, cliente });

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="payload" value={payloadJson} />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="etiqueta">
          Fecha de emisión
          <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required className="input" />
        </label>
        <label className="etiqueta">
          Condición de venta
          <input list="nv-cond-venta" value={condVenta} onChange={(e) => setCondVenta(e.target.value)} required className="input" />
          <datalist id="nv-cond-venta">
            {CONDICIONES_VENTA_NV.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="etiqueta">
          Condición de entrega
          <input list="nv-cond-entrega" value={condEntrega} onChange={(e) => setCondEntrega(e.target.value)} required className="input" />
          <datalist id="nv-cond-entrega">
            {CONDICIONES_ENTREGA_NV.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </label>
        <label className="etiqueta">
          Observaciones
          <input value={observaciones} onChange={(e) => setObservaciones(e.target.value)} maxLength={500} className="input" />
        </label>
      </div>

      {!edicion && (
      <section className="flex flex-col gap-3 rounded-btn border border-line p-4">
        <div>
          <h3 className="text-lg">Datos del cliente</h3>
          <p className="text-sm text-foreground/70">
            Obligatorios para emitir. Se guardan en la ficha del cliente.
            {conFactura ? " Se factura: hacen falta CUIT y condición frente al IVA." : " Sin factura: hace falta el documento."}
            {numeroClienteNuevo && ` El cliente no tiene número: al emitir se le asigna el ${numeroClienteNuevo}.`}
          </p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CampoCliente etiqueta="Dirección *" valor={cliente.direccion} onChange={(v) => campo("direccion", v)} error={errorDe("direccion")} requerido />
          <CampoCliente etiqueta="Localidad *" valor={cliente.localidad} onChange={(v) => campo("localidad", v)} error={errorDe("localidad")} requerido />
          <CampoCliente etiqueta="Código postal *" valor={cliente.codigoPostal} onChange={(v) => campo("codigoPostal", v)} error={errorDe("codigoPostal")} requerido />
          <CampoCliente etiqueta="Provincia" valor={cliente.provincia} onChange={(v) => campo("provincia", v)} error={errorDe("provincia")} />
          <CampoCliente etiqueta="Teléfono *" valor={cliente.telefono} onChange={(v) => campo("telefono", v)} error={errorDe("telefono")} requerido tipo="tel" />
          {conFactura ? (
            <>
              <CampoCliente etiqueta="CUIT *" valor={cliente.cuit} onChange={(v) => campo("cuit", v)} error={errorDe("cuit")} requerido />
              <label className="etiqueta">
                Condición frente al IVA *
                <select value={cliente.condicionIva} onChange={(e) => campo("condicionIva", e.target.value)} required className="input">
                  <option value="">Elegí…</option>
                  {CONDICIONES_IVA.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            </>
          ) : (
            <>
              <label className="etiqueta">
                Tipo de documento *
                <select value={cliente.tipoDocumento} onChange={(e) => campo("tipoDocumento", e.target.value)} required className="input">
                  <option value="">Elegí…</option>
                  {TIPOS_DOCUMENTO.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
              <CampoCliente
                etiqueta="Número de documento *"
                valor={cliente.numeroDocumento}
                onChange={(v) => campo("numeroDocumento", v)}
                error={errorDe("numeroDocumento")}
                requerido
              />
            </>
          )}
        </div>
      </section>
      )}

      <div className="overflow-x-auto rounded-btn border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-tint text-xs uppercase tracking-wide">
            <tr>
              <th className="px-3 py-2">Incluir</th>
              <th className="px-3 py-2">Código</th>
              <th className="px-3 py-2">Descripción</th>
              <th className="px-3 py-2 text-right">Cantidad</th>
              <th className="px-3 py-2 text-right">Precio s/IVA</th>
              <th className="px-3 py-2 text-right">Subtotal</th>
              <th className="px-3 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const st = subtotal(f);
              return (
                <tr key={f.key} className={`border-t border-line align-top ${f.incluir ? "" : "opacity-50"}`}>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={f.incluir}
                      onChange={(e) => cambiar(f.key, { incluir: e.target.checked })}
                      aria-label="Incluir este renglón"
                      className="mt-2 h-4 w-4"
                    />
                  </td>
                  <td className="px-3 py-2">
                    <input
                      value={f.codigo}
                      onChange={(e) => cambiar(f.key, { codigo: e.target.value })}
                      readOnly={edicion !== undefined && f.presupuestoItemId !== null}
                      aria-label="Código"
                      className="input w-48"
                    />
                    {f.presupuestoItemId !== null && !edicion && (
                      <p className="mt-1 text-xs text-foreground/70">
                        {f.codigo.trim() !== f.codigoOriginal
                          ? "Se revisa al emitir"
                          : f.articuloNuevo
                            ? "Artículo nuevo: se crea al emitir"
                            : "Artículo existente"}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <textarea
                      value={f.descripcion}
                      onChange={(e) => cambiar(f.key, { descripcion: e.target.value })}
                      aria-label="Descripción"
                      rows={2}
                      className="input min-w-72"
                    />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <div className="flex items-center justify-end gap-1">
                      <input
                        value={f.cantidad}
                        onChange={(e) => cambiar(f.key, { cantidad: e.target.value })}
                        inputMode="decimal"
                        aria-label="Cantidad"
                        className="input w-28 text-right"
                      />
                      <select value={f.unidad} onChange={(e) => cambiar(f.key, { unidad: e.target.value as Renglon["unidad"] })} aria-label="Unidad" className="input w-20">
                        <option value="Unid">u.</option>
                        <option value="Kg">kg</option>
                      </select>
                    </div>
                    {sugerencia(f) && (
                      <div className="mt-1 flex items-center justify-end gap-1 text-xs text-foreground/70">
                        <span>{sugerencia(f)!.texto}</span>
                        <BotonIcono
                          icono={ArrowDownToLine}
                          titulo="Usar esta cantidad"
                          tono="brand"
                          onClick={() => cambiar(f.key, { cantidad: numeroAr(sugerencia(f)!.cantidad) })}
                        />
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <input
                      value={f.precio}
                      onChange={(e) => cambiar(f.key, { precio: e.target.value })}
                      inputMode="decimal"
                      aria-label="Precio unitario sin IVA"
                      className="input w-28 text-right"
                    />
                    {f.precioPresupuesto !== null && numeroDeTextoNv(f.precio) !== f.precioPresupuesto && (
                      <p className="mt-1 text-xs text-danger">Presupuesto: {peso.format(f.precioPresupuesto)}</p>
                    )}
                  </td>
                  <td className="px-3 py-2 pt-4 text-right font-semibold text-strong">{st === null ? "—" : peso.format(st)}</td>
                  <td className="px-3 py-2 pt-3">
                    {f.presupuestoItemId === null && <BotonIcono icono={X} titulo="Quitar renglón" tono="peligro" onClick={() => quitar(f.key)} />}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t border-line bg-tint">
              <td colSpan={5} className="px-3 py-3 text-right font-semibold">
                Importe total (no incluye IVA)
              </td>
              <td className="px-3 py-3 text-right text-lg font-bold text-brand">{peso.format(total)}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={agregar} className="btn btn-secondary">
          <Plus size={18} aria-hidden="true" /> Agregar renglón
        </button>
        <button type="submit" disabled={pendiente || incluidas.length === 0} className="btn btn-primary disabled:opacity-60">
          {edicion ? (
            <>
              <Save size={18} aria-hidden="true" /> {pendiente ? "Guardando…" : "Guardar cambios"}
            </>
          ) : (
            <>
              <FileCheck size={18} aria-hidden="true" /> {pendiente ? "Emitiendo…" : "Emitir nota de venta"}
            </>
          )}
        </button>
        {state?.error && (
          <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
            {state.error}
          </p>
        )}
      </div>
    </form>
  );
}

function CampoCliente({
  etiqueta,
  valor,
  onChange,
  error,
  requerido = false,
  tipo = "text",
}: {
  etiqueta: string;
  valor: string;
  onChange: (v: string) => void;
  error: string | null;
  requerido?: boolean;
  tipo?: "text" | "tel";
}) {
  return (
    <label className="etiqueta">
      {etiqueta}
      <input type={tipo} value={valor} onChange={(e) => onChange(e.target.value)} required={requerido} aria-invalid={error ? true : undefined} className="input" />
      {error && <span className="error-campo">{error}</span>}
    </label>
  );
}
