"use client";

import { useActionState } from "react";
import { POLIMERO_CM2_DEFECTO, type ParametrosUsd } from "@/lib/pricing/tarifas";
import { CONDICIONES } from "@/lib/pricing/types";
import { porcentajeATexto } from "@/lib/parametros-form";
import { guardarParametros, type ParametrosState } from "./actions";
import { Trash } from "lucide-react";

type Props = {
  datos: ParametrosUsd;
  dolarModo: "bna" | "manual";
  dolarManual: number;
};

type Ctx = { valores?: Record<string, string>; errores: Record<string, string> };

function Num({ ctx, name, defecto, ancho = "w-28", sufijo }: { ctx: Ctx; name: string; defecto: string; ancho?: string; sufijo?: string }) {
  const error = ctx.errores[name];
  return (
    <span className="inline-flex flex-col">
      <span className="inline-flex items-center gap-1">
        <input
          name={name}
          defaultValue={ctx.valores?.[name] ?? defecto}
          inputMode="decimal"
          aria-invalid={error ? true : undefined}
          className={`input py-1 text-sm ${ancho}`}
        />
        {sufijo && <span className="text-xs text-foreground/70">{sufijo}</span>}
      </span>
      {error && <span className="error-campo">{error}</span>}
    </span>
  );
}

function Tabla({ titulo, ayuda, cabeceras, children }: { titulo: string; ayuda?: string; cabeceras: string[]; children: React.ReactNode }) {
  return (
    <section className="rounded-btn border border-line">
      <div className="border-b border-line bg-tint px-4 py-3">
        <h2 className="text-base">{titulo}</h2>
        {ayuda && <p className="mt-1 text-xs">{ayuda}</p>}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="text-xs uppercase tracking-wide">
              {cabeceras.map((c) => (
                <th key={c} className="px-4 py-2 font-semibold">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </section>
  );
}

export function ParametrosForm({ datos, dolarModo, dolarManual }: Props) {
  const [state, action, pending] = useActionState<ParametrosState, FormData>(guardarParametros, undefined);
  const err = state?.errores ?? {};
  // Tras un error se conserva lo tipeado; si no, el valor vigente.
  const v = (clave: string, defecto: string) => state?.valores?.[clave] ?? defecto;
  const ctx: Ctx = { valores: state?.valores, errores: err };

  const fila = (nombre: string, celdas: React.ReactNode[]) => (
    <tr key={nombre} className="border-t border-line">
      <td className="px-4 py-2 font-semibold text-strong">{nombre}</td>
      {celdas.map((c, i) => (
        <td key={i} className="px-4 py-2">{c}</td>
      ))}
    </tr>
  );

  const usdRec = (pre: string, p: { usd: number; recargo: number }) => [
    <Num ctx={ctx} key="u" name={`${pre}.usd`} defecto={String(p.usd)} />,
    <Num ctx={ctx} key="r" name={`${pre}.rec`} defecto={porcentajeATexto(p.recargo)} ancho="w-20" sufijo="%" />,
  ];

  const filasPesos = (pre: "conf" | "adic", reg: Record<string, number>) =>
    Object.entries(reg).map(([k, val]) =>
      fila(k, [
        <Num ctx={ctx} key="v" name={`${pre}.${k}`} defecto={String(val)} />,
        <label key="q" title="Quitar esta fila al guardar" className="flex items-center gap-2 text-xs text-foreground/70">
          <input
            type="checkbox"
            name={`quitar.${pre}.${k}`}
            defaultChecked={v(`quitar.${pre}.${k}`, "") === "on"}
            aria-label="Quitar esta fila al guardar"
          />
          <Trash size={14} aria-hidden="true" />
        </label>,
      ]),
    );

  const filaNueva = (pre: "conf" | "adic") => (
    <tr className="border-t border-line bg-tint/50">
      <td className="px-4 py-2">
        <input
          name={`${pre}Nueva.nombre`}
          defaultValue={v(`${pre}Nueva.nombre`, "")}
          placeholder="Agregar nueva…"
          aria-invalid={err[`${pre}Nueva.nombre`] ? true : undefined}
          className="input py-1 text-sm"
        />
        {err[`${pre}Nueva.nombre`] && <span className="error-campo">{err[`${pre}Nueva.nombre`]}</span>}
      </td>
      <td className="px-4 py-2">
        <Num ctx={ctx} name={`${pre}Nueva.valor`} defecto="" />
      </td>
      <td />
    </tr>
  );

  return (
    <form action={action} className="flex flex-col gap-6">
      <section className="rounded-btn border border-line p-4">
        <h2 className="mb-3 text-base">Dólar y generales</h2>
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-wrap items-end gap-6">
            <legend className="mb-1 text-sm font-semibold text-strong">Dólar de cotización</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="dolarModo" value="bna" defaultChecked={v("dolarModo", dolarModo) === "bna"} />
              Automático: venta del Banco Nación
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="dolarModo" value="manual" defaultChecked={v("dolarModo", dolarModo) === "manual"} />
              Manual
            </label>
            <label className="etiqueta">
              Valor manual (también es el de emergencia si el BNA no responde)
              <Num ctx={ctx} name="dolarManual" defecto={String(dolarManual)} sufijo="$ por USD" />
            </label>
          </fieldset>
          <div className="flex flex-wrap gap-6">
            <label className="etiqueta">
              Costo fijo
              <Num ctx={ctx} name="costoFijo" defecto={porcentajeATexto(datos.costoFijo)} ancho="w-20" sufijo="%" />
            </label>
            <label className="etiqueta">
              IVA sobre el material (venta sin factura)
              <Num ctx={ctx} name="ivaMaterial" defecto={String(datos.ivaMaterial)} ancho="w-20" sufijo="× (1,21 = 21%)" />
            </label>
            <label className="etiqueta">
              Pegado manual
              <Num ctx={ctx} name="pegado" defecto={String(datos.pegadoPor1000u)} sufijo="$ cada 1000 u" />
            </label>
          </div>
        </div>
      </section>

      <Tabla titulo="Materia prima virgen" ayuda="Precio en USD por kg más un recargo. El coeficiente es kg por cada cm de ancho y micrón, cada 1000 m." cabeceras={["Material", "USD/kg", "Recargo", "Coeficiente"]}>
        {Object.entries(datos.materialUsd).map(([k, p]) =>
          fila(k, [...usdRec(`mat.${k}`, p), <Num ctx={ctx} key="c" name={`coef.${k}`} defecto={String(datos.coefMaterial[k])} ancho="w-24" />]),
        )}
      </Tabla>

      <Tabla titulo="Reciclados" ayuda="Se calculan como una variación sobre el precio de B/D (−45 = 45% más barato)." cabeceras={["Material", "Variación vs B/D", "Coeficiente"]}>
        {Object.entries(datos.recicladoVsBD).map(([k, p]) =>
          fila(k, [
            <Num ctx={ctx} key="v" name={`rec.${k}`} defecto={porcentajeATexto(p)} ancho="w-20" sufijo="%" />,
            <Num ctx={ctx} key="c" name={`coef.${k}`} defecto={String(datos.coefMaterial[k])} ancho="w-24" />,
          ]),
        )}
      </Tabla>

      <Tabla titulo="Fasón de extrusión" cabeceras={["Ancho", "USD/kg", "Recargo"]}>
        {fila("Hasta 20 cm", usdRec("fasonMenos20", datos.fasonMenos20))}
        {fila("Más de 20 cm", usdRec("fasonMas20", datos.fasonMas20))}
      </Tabla>

      <Tabla titulo="Fasón de impresión" ayuda="USD cada 1000 m, por cara." cabeceras={["Colores", "USD / 1000 m", "Recargo"]}>
        {Object.entries(datos.impresionUsd).map(([k, p]) => fila(`${k} color${k === "1" ? "" : "es"}`, usdRec(`imp.${k}`, p)))}
      </Tabla>

      <Tabla titulo="Masters de color" ayuda="USD por kg de master." cabeceras={["Color", "USD/kg", "Recargo"]}>
        {Object.entries(datos.masterUsd).map(([k, p]) => fila(k, usdRec(`master.${k}`, p)))}
      </Tabla>

      <Tabla titulo="Pegas" cabeceras={["Tipo", "USD", "Recargo"]}>
        {fila("Pega común (P01)", usdRec("pega.comun", datos.pegaComunUsd))}
        {fila("Pega inviolable (P02)", usdRec("pega.inv", datos.pegaInviolableUsd))}
      </Tabla>

      <Tabla
        titulo="Polímero"
        ayuda="USD por cm² de polímero (hoja Polimero del Excel). Se cobra aparte en la primera compra: (ancho del diseño + 3) × (largo + 3) × colores × caras."
        cabeceras={["Concepto", "USD/cm²", "Recargo"]}
      >
        {fila("Polímero por cm²", usdRec("polimero", datos.polimeroCm2 ?? POLIMERO_CM2_DEFECTO))}
      </Tabla>

      <Tabla titulo="Confección" ayuda="Pesos cada 1000 unidades. Una tarifa en $0 no suma costo a la cotización: confirmá los valores con el dueño." cabeceras={["Tipo", "$ cada 1000 u", ""]}>
        {filasPesos("conf", datos.confeccionPor1000u)}
        {filaNueva("conf")}
      </Tabla>

      <Tabla titulo="Adicionales" ayuda="Pesos por cada 1000 m de film. Las pegas combinadas (P01, P02, UP-P01) se calculan solas." cabeceras={["Adicional", "$ / 1000 m", ""]}>
        {filasPesos("adic", datos.adicionalPesos)}
        {filaNueva("adic")}
      </Tabla>

      <Tabla titulo="Condiciones de venta" ayuda="Multiplicadores sobre el costo (1,34 = 34% más)." cabeceras={["Condición", "Venta por unidad", "Venta por kg"]}>
        {CONDICIONES.map((c) =>
          fila(c, [
            <Num ctx={ctx} key="u" name={`multU.${c}`} defecto={String(datos.multUnidad[c])} ancho="w-24" />,
            <Num ctx={ctx} key="k" name={`multK.${c}`} defecto={String(datos.multKg[c])} ancho="w-24" />,
          ]),
        )}
      </Tabla>

      <section className="rounded-btn border border-line p-4">
        <label className="etiqueta max-w-xl">
          Motivo del cambio (queda en el historial)
          <input name="motivo" defaultValue={v("motivo", "")} aria-invalid={err.motivo ? true : undefined} className="input" placeholder="Ej.: aumento de resina del 5%" />
          {err.motivo && <span className="error-campo">{err.motivo}</span>}
        </label>
        {state?.mensaje && <p role="alert" className="mt-3 rounded-btn aviso-error px-3 py-2 text-sm">{state.mensaje}</p>}
        {state?.ok && <p role="status" className="mt-3 rounded-btn bg-tint px-3 py-2 text-sm text-brand">{state.ok}</p>}
        <button type="submit" disabled={pending} className="btn btn-primary mt-4 disabled:opacity-60">
          {pending ? "Guardando…" : "Guardar nueva versión"}
        </button>
      </section>
    </form>
  );
}
