"use client";

import { useActionState, useMemo, useState } from "react";
import { SelectorCliente } from "@/components/SelectorCliente";
import { codigoNuevoParaCliente, numeroClienteIpn, parsearCodigoArticulo } from "@/lib/articulos-ipn";
import { numeroDeTexto } from "@/lib/facturacion";
import { calcularOt, type OtCalculo } from "@/lib/ot/calculo";
import { formatearMinutos } from "@/lib/ot/formato";
import { ordenSchema, PRIORIDADES_OT, type OrdenPayload } from "@/lib/ot/input";
import {
  ABIERTOS,
  ADHESIVOS,
  BOBINA_TIPOS,
  CARAS,
  CILINDROS_SUGERIDOS,
  COLORES_FILM,
  COLORES_IMPRESION,
  CONFECCIONES_OT,
  FUNDAS,
  GRADOS_MASTER,
  MAQUINAS_EXTRUSION,
  MATERIALES_OT,
  PALLETS,
  PCT_MASTER_SUGERIDOS,
  PERFORACIONES,
  PISTAS,
  POSTURAS,
  POSTURAS_IMPRESION,
  REFILADOS,
  SI_NO,
  TIPOS_EMBALAJE,
  TRATADOS,
  type Rendimientos,
} from "@/lib/ot/opciones";
import { guardarOrden, type GuardarOrdenState } from "./actions";

export type ClienteOpcion = {
  id: number;
  razonSocial: string;
  cuit: string | null;
  codigo: string | null;
  nombreFantasia: string | null;
};

/** El formulario guarda todo como texto; al calcular se convierte. */
type Form = {
  clienteId: string;
  oc: string;
  trabajo: string;
  codigoInterno: string;
  fechaEntrega: string;
  descripcionMaterial: string;
  prioridad: string;
  extrusion: {
    maquina: string;
    medida: string;
    micronaje: string;
    metros: string;
    mtsPorBobina: string;
    color: string;
    colorDetalle: string;
    bobinaTipo: string;
    tratado: string;
    material: string;
    pctLineal: string;
    pctMaster: string;
    gradoMaster: string;
    kgPedido: string;
    codigoMaterial: string;
    codigoLineal: string;
    masterColor: string;
    codigoMaster: string;
    nota: string;
  };
  impresion: {
    cilindro: string;
    carasIguales: string;
    /** "" = Continuo. */
    posturas: string;
    colores: string;
    /** Nombre de cada color; se guardan los primeros `colores`. */
    tintas: string[];
    caras: string;
    postura: string;
    tacoReg: boolean;
    tacoGp: boolean;
    infoAdic: boolean;
    abierto1Lado: boolean;
    refilado: boolean;
    otros: boolean;
    maquina: string;
    nota: string;
  };
  confeccion: {
    tipo: string;
    refilado: string;
    abierto: string;
    perforacion: string;
    adhesivo: string;
    ultrasonido: string;
    troquelado: string;
    troquelManual: string;
    /** Solo sin cilindro. */
    largo: string;
    pista: string;
    nota: string;
  };
  embalaje: { tipo: string; funda: string; fundaMedida: string; pallet: string; envioTransporte: boolean };
  nota: string;
  observaciones: string;
  muestra: string;
  rendimientos: Record<keyof Rendimientos, string>;
};

const txt = (v: number | string | null | undefined) => (v === null || v === undefined ? "" : String(v));
/** Numero a la argentina: "12,5", "12.5", "1.500" (= 1500), "10.000,5"; vacio o ilegible -> NaN (el schema lo rechaza con un mensaje). */
const num = (t: string): number => numeroDeTexto(t) ?? NaN;
const numONull = (t: string) => (t.trim() === "" ? null : num(t));
/** Vacio = el valor por defecto; ilegible = NaN, para que el schema avise en vez de guardar el defecto. */
const numO = (t: string, defecto: number) => (t.trim() === "" ? defecto : num(t));
const oNull = (t: string) => (t === "" ? null : t);
/** Campo nuevo y optativo: vacio no se guarda, asi las OT viejas no muestran cambios en el historial al editarlas. */
const opt = (t: string) => (t.trim() === "" ? undefined : t.trim());

function aForm(p: OrdenPayload): Form {
  const d = p.datos;
  return {
    clienteId: p.clienteId > 0 ? String(p.clienteId) : "",
    oc: p.oc,
    trabajo: p.trabajo,
    codigoInterno: p.codigoInterno,
    fechaEntrega: p.fechaEntrega,
    descripcionMaterial: d.descripcionMaterial,
    prioridad: d.prioridad ?? "Normal",
    extrusion: {
      maquina: txt(d.extrusion.maquina),
      medida: d.extrusion.medida > 0 ? txt(d.extrusion.medida) : "",
      micronaje: d.extrusion.micronaje > 0 ? txt(d.extrusion.micronaje) : "",
      metros: txt(d.extrusion.metros),
      mtsPorBobina: txt(d.extrusion.mtsPorBobina),
      color: txt(d.extrusion.color),
      colorDetalle: d.extrusion.colorDetalle ?? "",
      bobinaTipo: txt(d.extrusion.bobinaTipo),
      tratado: txt(d.extrusion.tratado),
      material: txt(d.extrusion.material),
      pctLineal: txt(d.extrusion.pctLineal),
      pctMaster: txt(d.extrusion.pctMaster),
      gradoMaster: txt(d.extrusion.gradoMaster),
      kgPedido: txt(d.extrusion.kgPedido),
      codigoMaterial: d.extrusion.codigoMaterial ?? "",
      codigoLineal: d.extrusion.codigoLineal ?? "",
      masterColor: d.extrusion.masterColor ?? "",
      codigoMaster: d.extrusion.codigoMaster ?? "",
      nota: d.extrusion.nota ?? "",
    },
    impresion: {
      cilindro: txt(d.impresion.cilindro),
      carasIguales: txt(d.impresion.carasIguales),
      posturas: txt(d.impresion.posturas),
      colores: txt(d.impresion.colores),
      tintas: d.impresion.tintas ?? [],
      caras: txt(d.impresion.caras),
      postura: txt(d.impresion.postura),
      tacoReg: d.impresion.tacoReg,
      tacoGp: d.impresion.tacoGp,
      infoAdic: d.impresion.infoAdic,
      abierto1Lado: d.impresion.abierto1Lado,
      refilado: d.impresion.refilado,
      otros: d.impresion.otros,
      maquina: d.impresion.maquina ?? "",
      nota: d.impresion.nota ?? "",
    },
    confeccion: {
      tipo: d.confeccion.tipo,
      refilado: txt(d.confeccion.refilado),
      abierto: txt(d.confeccion.abierto),
      perforacion: txt(d.confeccion.perforacion),
      adhesivo: txt(d.confeccion.adhesivo),
      ultrasonido: txt(d.confeccion.ultrasonido),
      troquelado: txt(d.confeccion.troquelado),
      troquelManual: txt(d.confeccion.troquelManual),
      largo: txt(d.confeccion.largo),
      pista: d.confeccion.pista,
      nota: d.confeccion.nota ?? "",
    },
    embalaje: {
      tipo: d.embalaje.tipo,
      funda: d.embalaje.funda,
      fundaMedida: txt(d.embalaje.fundaMedida),
      pallet: txt(d.embalaje.pallet),
      envioTransporte: d.embalaje.envioTransporte,
    },
    nota: d.nota,
    observaciones: d.observaciones,
    muestra: d.muestra,
    rendimientos: {
      kgPorHoraExtrusion: txt(d.rendimientos.kgPorHoraExtrusion),
      minPorColorMontaje: txt(d.rendimientos.minPorColorMontaje),
      minPorCaraCada1000m: txt(d.rendimientos.minPorCaraCada1000m),
      unidPorMinutoConfeccion: txt(d.rendimientos.unidPorMinutoConfeccion),
      unidPaqueteInd: txt(d.rendimientos.unidPaqueteInd),
      unidPaqueteGde: txt(d.rendimientos.unidPaqueteGde),
    },
  };
}

function aPayload(f: Form, fijos: { presupuestoId: number | null; presupuestoItemId: number | null }): unknown {
  const r = f.rendimientos;
  return {
    clienteId: Number(f.clienteId),
    presupuestoId: fijos.presupuestoId,
    presupuestoItemId: fijos.presupuestoItemId,
    oc: f.oc,
    trabajo: f.trabajo,
    codigoInterno: f.codigoInterno,
    fechaEntrega: f.fechaEntrega,
    datos: {
      descripcionMaterial: f.descripcionMaterial,
      prioridad: f.prioridad === "Urgente" ? "Urgente" : undefined,
      extrusion: {
        maquina: oNull(f.extrusion.maquina),
        medida: num(f.extrusion.medida),
        micronaje: num(f.extrusion.micronaje),
        // Sin metros la OT no tiene sentido: vacio o ilegible da error, no 0.
        metros: num(f.extrusion.metros),
        mtsPorBobina: numONull(f.extrusion.mtsPorBobina),
        color: oNull(f.extrusion.color),
        ...(f.extrusion.color === "Color" && f.extrusion.colorDetalle.trim() !== "" ? { colorDetalle: f.extrusion.colorDetalle.trim() } : {}),
        bobinaTipo: oNull(f.extrusion.bobinaTipo),
        tratado: oNull(f.extrusion.tratado),
        material: oNull(f.extrusion.material),
        pctLineal: numO(f.extrusion.pctLineal, 0),
        pctMaster: numO(f.extrusion.pctMaster, 0),
        gradoMaster: oNull(f.extrusion.gradoMaster),
        kgPedido: f.extrusion.kgPedido.trim() === "" ? undefined : num(f.extrusion.kgPedido),
        codigoMaterial: opt(f.extrusion.codigoMaterial),
        codigoLineal: opt(f.extrusion.codigoLineal),
        masterColor: opt(f.extrusion.masterColor),
        codigoMaster: opt(f.extrusion.codigoMaster),
        nota: opt(f.extrusion.nota),
      },
      impresion: {
        cilindro: numONull(f.impresion.cilindro),
        carasIguales: oNull(f.impresion.carasIguales),
        posturas: numONull(f.impresion.posturas),
        colores: numO(f.impresion.colores, 0),
        tintas: (() => {
          const t = Array.from({ length: numO(f.impresion.colores, 0) }, (_, n) => (f.impresion.tintas[n] ?? "").trim());
          return t.every((x) => x === "") ? [] : t;
        })(),
        caras: numO(f.impresion.caras, 1),
        postura: oNull(f.impresion.postura),
        tacoReg: f.impresion.tacoReg,
        tacoGp: f.impresion.tacoGp,
        infoAdic: f.impresion.infoAdic,
        abierto1Lado: f.impresion.abierto1Lado,
        refilado: f.impresion.refilado,
        otros: f.impresion.otros,
        maquina: opt(f.impresion.maquina),
        nota: opt(f.impresion.nota),
      },
      confeccion: {
        tipo: f.confeccion.tipo,
        refilado: oNull(f.confeccion.refilado),
        abierto: oNull(f.confeccion.abierto),
        perforacion: oNull(f.confeccion.perforacion),
        adhesivo: oNull(f.confeccion.adhesivo),
        ultrasonido: oNull(f.confeccion.ultrasonido),
        troquelado: oNull(f.confeccion.troquelado),
        troquelManual: oNull(f.confeccion.troquelManual),
        // Con cilindro el largo es opcional: vacio, sale del cilindro / posturas.
        largo: numONull(f.confeccion.largo),
        pista: f.confeccion.pista,
        nota: opt(f.confeccion.nota),
      },
      embalaje: {
        tipo: f.embalaje.tipo,
        funda: f.embalaje.funda,
        fundaMedida: oNull(f.embalaje.fundaMedida),
        pallet: oNull(f.embalaje.pallet),
        envioTransporte: f.embalaje.envioTransporte,
      },
      nota: f.nota,
      observaciones: f.observaciones,
      muestra: f.muestra,
      rendimientos: {
        kgPorHoraExtrusion: num(r.kgPorHoraExtrusion),
        minPorColorMontaje: num(r.minPorColorMontaje),
        minPorCaraCada1000m: num(r.minPorCaraCada1000m),
        unidPorMinutoConfeccion: num(r.unidPorMinutoConfeccion),
        unidPaqueteInd: num(r.unidPaqueteInd),
        unidPaqueteGde: num(r.unidPaqueteGde),
      },
    },
  };
}

// --- Controles ---------------------------------------------------------------

function Campo({ etiqueta, children, ancho }: { etiqueta: string; children: React.ReactNode; ancho?: string }) {
  return (
    <label className={`etiqueta ${ancho ?? ""}`}>
      {etiqueta}
      {children}
    </label>
  );
}

function Sel({
  valor,
  onChange,
  opciones,
  vacio,
}: {
  valor: string;
  onChange: (v: string) => void;
  opciones: readonly (string | number)[];
  /** Texto de la opcion vacia; sin este prop el campo es obligatorio. */
  vacio?: string;
}) {
  return (
    <select value={valor} onChange={(e) => onChange(e.target.value)} className="input">
      {vacio !== undefined && <option value="">{vacio}</option>}
      {opciones.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function Num({
  valor,
  onChange,
  lista,
  id,
  placeholder,
}: {
  valor: string;
  onChange: (v: string) => void;
  lista?: readonly number[];
  id?: string;
  placeholder?: string;
}) {
  return (
    <>
      <input
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        inputMode="decimal"
        placeholder={placeholder}
        className="input"
        list={lista ? id : undefined}
      />
      {lista && id && (
        <datalist id={id}>
          {lista.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
      )}
    </>
  );
}

function Check({ etiqueta, valor, onChange }: { etiqueta: string; valor: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-strong">
      <input type="checkbox" checked={valor} onChange={(e) => onChange(e.target.checked)} />
      {etiqueta}
    </label>
  );
}

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-btn border border-line p-4">
      <h2 className="mb-3 text-base">{titulo}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">{children}</div>
    </section>
  );
}

// --- Resumen -----------------------------------------------------------------

const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const n0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

function Resumen({ c }: { c: OtCalculo }) {
  const filas: [string, string][] = [
    ["Kg totales", `${n1.format(c.kgTotal)} kg`],
    ["Bobinas", `${n1.format(c.totalBobinas)} · ${n2.format(c.kgPorBobina)} kg c/u`],
    ["Material / lineal / master", `${n1.format(c.kgMaterial)} / ${n1.format(c.kgLineal)} / ${n2.format(c.kgMaster)} kg`],
    ["Extrusión", formatearMinutos(c.tiempoExtrusionMin)],
    ["Impresión", `${formatearMinutos(c.tiempoImpresionTotalMin)} (montaje ${formatearMinutos(c.tiempoMontadoMin)})`],
    [
      "Bolsa",
      c.largo === null ? `${n2.format(c.ancho)} cm (sin confección)` : `${n2.format(c.ancho)} x ${n2.format(c.largo)} cm`,
    ],
    ["Bolsas aprox.", c.bolsasAprox > 0 ? n0.format(c.bolsasAprox) : "—"],
    ["Confección", formatearMinutos(c.tiempoConfeccionMin)],
    ["Kg por paquete", c.kgPorPaqueteEmbalaje > 0 ? `${n2.format(c.kgPorPaqueteEmbalaje)} kg` : "—"],
    [
      "Paquetes grandes",
      c.totalPaquetesGde > 0 ? `${n1.format(c.totalPaquetesGde)} · ${n2.format(c.kgPorPaqueteGde)} kg c/u` : "—",
    ],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {filas.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-foreground/70">{k}</dt>
          <dd className="text-right font-semibold text-strong">{v}</dd>
        </div>
      ))}
      <div className="contents">
        <dt className="border-t border-line pt-2 font-semibold">Tiempo total</dt>
        <dd className="border-t border-line pt-2 text-right text-lg font-bold text-brand">{formatearMinutos(c.tiempoTotalMin)}</dd>
      </div>
    </dl>
  );
}

// --- Editor ------------------------------------------------------------------

/** Para proponer el codigo de un diseno nuevo ("NNN-Apodo-NN"): de `codigosParaOt` en articulos.ts. */
export type CodigosOt = { usados: string[]; proximoNumeroCliente: number };

function proponerCodigo(clientes: ClienteOpcion[], codigos: CodigosOt, clienteId: string) {
  const cl = clientes.find((x) => String(x.id) === clienteId);
  return cl ? codigoNuevoParaCliente(cl, codigos.proximoNumeroCliente, codigos.usados) : null;
}

export function EditorOrden({
  clientes,
  codigos,
  inicial,
  ordenId,
  origen,
}: {
  clientes: ClienteOpcion[];
  codigos: CodigosOt;
  inicial: OrdenPayload;
  /** Si viene, se edita esa orden; si no, se crea una nueva. */
  ordenId?: number;
  origen?: { presupuestoNumero: string; orden: number };
}) {
  const [state, action, pending] = useActionState<GuardarOrdenState, FormData>(guardarOrden, undefined);
  // Una OT nueva (a mano o desde un item de presupuesto) con el cliente elegido y sin codigo arranca con
  // el del proximo diseno del cliente; al editar se respeta lo guardado.
  const [arranque] = useState(() => {
    const form = aForm(inicial);
    const codigo = ordenId === undefined && form.codigoInterno.trim() === "" ? proponerCodigo(clientes, codigos, form.clienteId)?.codigo : undefined;
    return { form: codigo ? { ...form, codigoInterno: codigo } : form, codigoAuto: codigo ?? null };
  });
  const [f, setF] = useState<Form>(arranque.form);
  const { presupuestoId, presupuestoItemId } = inicial;

  const parsed = useMemo(
    () => ordenSchema.safeParse(aPayload(f, { presupuestoId, presupuestoItemId })),
    [f, presupuestoId, presupuestoItemId],
  );
  const calculo = useMemo(() => (parsed.success ? calcularOt(parsed.data.datos) : null), [parsed]);
  const payloadJson = useMemo(() => (parsed.success ? JSON.stringify(parsed.data) : ""), [parsed]);
  const mensaje = parsed.success ? null : (parsed.error.issues[0]?.message ?? "Completá los datos.");

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((prev) => ({ ...prev, [k]: v }));

  // Codigo de un diseno nuevo del cliente: se completa solo al elegir el cliente si el campo esta vacio
  // (o tiene el que se completo solo para otro cliente). Un cliente sin numero de iPN recibe el proximo
  // al guardar (`numeroParaClienteNuevo` en la action).
  const [codigoAuto, setCodigoAuto] = useState<string | null>(arranque.codigoAuto);
  const propuestaPara = (clienteId: string) => proponerCodigo(clientes, codigos, clienteId);
  const propuesta = propuestaPara(f.clienteId);
  const elegirCliente = (v: string) => {
    const reemplaza = f.codigoInterno.trim() === "" || f.codigoInterno === codigoAuto;
    const nueva = reemplaza ? propuestaPara(v) : null;
    setF((prev) => (reemplaza ? { ...prev, clienteId: v, codigoInterno: nueva?.codigo ?? "" } : { ...prev, clienteId: v }));
    if (reemplaza) setCodigoAuto(nueva?.codigo ?? null);
  };
  /** Los disenos que el cliente ya tiene, para repetir uno. */
  const numeroDelCliente = numeroClienteIpn(clientes.find((x) => String(x.id) === f.clienteId)?.codigo);
  const disenosDelCliente = useMemo(
    () =>
      numeroDelCliente === null
        ? []
        : codigos.usados
            .filter((c) => {
              const p = parsearCodigoArticulo(c);
              return p !== null && p.diseno !== null && p.numeroCliente === numeroDelCliente;
            })
            .sort(),
    [codigos.usados, numeroDelCliente],
  );
  const setE = <K extends keyof Form["extrusion"]>(k: K, v: Form["extrusion"][K]) =>
    setF((prev) => ({ ...prev, extrusion: { ...prev.extrusion, [k]: v } }));
  const setI = <K extends keyof Form["impresion"]>(k: K, v: Form["impresion"][K]) =>
    setF((prev) => ({ ...prev, impresion: { ...prev.impresion, [k]: v } }));
  const setC = <K extends keyof Form["confeccion"]>(k: K, v: Form["confeccion"][K]) =>
    setF((prev) => ({ ...prev, confeccion: { ...prev.confeccion, [k]: v } }));
  const setB = <K extends keyof Form["embalaje"]>(k: K, v: Form["embalaje"][K]) =>
    setF((prev) => ({ ...prev, embalaje: { ...prev.embalaje, [k]: v } }));
  const setR = (k: keyof Rendimientos, v: string) =>
    setF((prev) => ({ ...prev, rendimientos: { ...prev.rendimientos, [k]: v } }));

  const e = f.extrusion;
  const i = f.impresion;
  const c = f.confeccion;
  const b = f.embalaje;
  const r = f.rendimientos;

  return (
    <form action={action} className="flex w-full flex-col gap-6 lg:flex-row lg:items-start">
      <input type="hidden" name="payload" value={payloadJson} />
      {ordenId !== undefined && <input type="hidden" name="ordenId" value={ordenId} />}

      <div className="flex min-w-0 flex-1 flex-col gap-6">
        {origen && (
          <p className="rounded-btn bg-tint px-4 py-3 text-sm">
            Datos precargados del presupuesto <strong>{origen.presupuestoNumero}</strong>, ítem {origen.orden}. Revisá
            metros, cilindro y confección antes de guardar.
          </p>
        )}
        {state?.error && (
          <p role="alert" className="rounded-btn aviso-error px-4 py-3 text-sm">
            {state.error}
          </p>
        )}

        <Seccion titulo="Cabecera">
          <Campo etiqueta="Cliente *" ancho="col-span-2 lg:col-span-3">
            <SelectorCliente clientes={clientes} value={f.clienteId} onChange={elegirCliente} required />
          </Campo>
          <Campo etiqueta="OC del cliente">
            <input value={f.oc} onChange={(ev) => set("oc", ev.target.value)} className="input" />
          </Campo>
          <Campo etiqueta="Cód. interno">
            <input
              value={f.codigoInterno}
              onChange={(ev) => set("codigoInterno", ev.target.value)}
              className="input"
              list={disenosDelCliente.length > 0 ? "disenos-del-cliente" : undefined}
            />
            {disenosDelCliente.length > 0 && (
              <datalist id="disenos-del-cliente">
                {disenosDelCliente.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            )}
            {propuesta && f.codigoInterno.trim() === "" && (
              <span className="mt-1 block text-xs font-normal">
                Diseño nuevo:{" "}
                <button
                  type="button"
                  onClick={() => {
                    set("codigoInterno", propuesta.codigo);
                    setCodigoAuto(propuesta.codigo);
                  }}
                  className="font-semibold text-brand hover:underline"
                >
                  usar {propuesta.codigo}
                </button>
              </span>
            )}
            {propuesta?.numeroNuevo && f.codigoInterno === propuesta.codigo && (
              <span className="mt-1 block text-xs font-normal text-foreground/70">
                El cliente no tenía número: queda con el {String(propuesta.numero).padStart(3, "0")} al guardar.
              </span>
            )}
            {propuesta && !propuesta.numeroNuevo && f.codigoInterno === propuesta.codigo && disenosDelCliente.length > 0 && (
              <span className="mt-1 block text-xs font-normal text-foreground/70">
                Diseño nuevo. Si repite {disenosDelCliente.length === 1 ? "su diseño anterior" : `uno de sus ${disenosDelCliente.length} diseños`}, elegilo
                de la lista.
              </span>
            )}
          </Campo>
          <Campo etiqueta="Fecha de entrega *">
            <input type="date" value={f.fechaEntrega} onChange={(ev) => set("fechaEntrega", ev.target.value)} className="input" />
          </Campo>
          <Campo etiqueta="Prioridad">
            <Sel valor={f.prioridad} onChange={(v) => set("prioridad", v)} opciones={PRIORIDADES_OT} />
          </Campo>
          <Campo etiqueta="Trabajo *" ancho="col-span-2 lg:col-span-3">
            <input value={f.trabajo} onChange={(ev) => set("trabajo", ev.target.value)} className="input" />
          </Campo>
          <Campo etiqueta="Material (descripción)" ancho="col-span-2 lg:col-span-3">
            <input
              value={f.descripcionMaterial}
              onChange={(ev) => set("descripcionMaterial", ev.target.value)}
              className="input"
            />
          </Campo>
        </Seccion>

        <Seccion titulo="Extrusión">
          <Campo etiqueta="Máquina">
            <Sel valor={e.maquina} onChange={(v) => setE("maquina", v)} opciones={MAQUINAS_EXTRUSION} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Ancho de film (cm) *">
            <Num valor={e.medida} onChange={(v) => setE("medida", v)} />
          </Campo>
          <Campo etiqueta="Micronaje *">
            <Num valor={e.micronaje} onChange={(v) => setE("micronaje", v)} />
          </Campo>
          <Campo etiqueta="Metros *">
            <Num valor={e.metros} onChange={(v) => setE("metros", v)} />
          </Campo>
          <Campo etiqueta="Kg pedido">
            <Num valor={e.kgPedido} onChange={(v) => setE("kgPedido", v)} />
          </Campo>
          <Campo etiqueta="Mts por bobina *">
            <Num valor={e.mtsPorBobina} onChange={(v) => setE("mtsPorBobina", v)} />
          </Campo>
          <Campo etiqueta="Material">
            <Sel valor={e.material} onChange={(v) => setE("material", v)} opciones={MATERIALES_OT} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Código del material">
            <input value={e.codigoMaterial} onChange={(ev) => setE("codigoMaterial", ev.target.value)} maxLength={30} className="input" />
          </Campo>
          <Campo etiqueta="Color">
            <Sel valor={e.color} onChange={(v) => setE("color", v)} opciones={COLORES_FILM} vacio="Sin definir" />
          </Campo>
          {e.color === "Color" && (
            <Campo etiqueta="Nombre del color">
              <input
                value={e.colorDetalle}
                onChange={(ev) => setE("colorDetalle", ev.target.value)}
                maxLength={40}
                placeholder="Ej.: amarillo, RosaF1761"
                className="input"
              />
            </Campo>
          )}
          <Campo etiqueta="Bobina / fuelle">
            <Sel valor={e.bobinaTipo} onChange={(v) => setE("bobinaTipo", v)} opciones={BOBINA_TIPOS} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Tratado (caras)">
            <Sel valor={e.tratado} onChange={(v) => setE("tratado", v)} opciones={TRATADOS} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="% lineal">
            <Num valor={e.pctLineal} onChange={(v) => setE("pctLineal", v)} />
          </Campo>
          <Campo etiqueta="Código del lineal">
            <input value={e.codigoLineal} onChange={(ev) => setE("codigoLineal", ev.target.value)} maxLength={30} className="input" />
          </Campo>
          <Campo etiqueta="% master">
            <Num valor={e.pctMaster} onChange={(v) => setE("pctMaster", v)} lista={PCT_MASTER_SUGERIDOS} id="pct-master" />
          </Campo>
          <Campo etiqueta="Grado / master">
            <Sel valor={e.gradoMaster} onChange={(v) => setE("gradoMaster", v)} opciones={GRADOS_MASTER} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Master color">
            <input value={e.masterColor} onChange={(ev) => setE("masterColor", ev.target.value)} maxLength={40} className="input" />
          </Campo>
          <Campo etiqueta="Código del master">
            <input value={e.codigoMaster} onChange={(ev) => setE("codigoMaster", ev.target.value)} maxLength={30} className="input" />
          </Campo>
          <Campo etiqueta="Nota para extrusión" ancho="col-span-2 sm:col-span-4 lg:col-span-6">
            <input value={e.nota} onChange={(ev) => setE("nota", ev.target.value)} maxLength={500} className="input" />
          </Campo>
        </Seccion>

        <Seccion titulo="Impresión">
          <Campo etiqueta="Máquina impresora">
            <input value={i.maquina} onChange={(ev) => setI("maquina", ev.target.value)} maxLength={40} className="input" />
          </Campo>
          <Campo etiqueta="Cilindro (cm)">
            <Num valor={i.cilindro} onChange={(v) => setI("cilindro", v)} lista={CILINDROS_SUGERIDOS} id="cilindros" />
          </Campo>
          <Campo etiqueta="Bolsas por vuelta">
            <Sel valor={i.posturas} onChange={(v) => setI("posturas", v)} opciones={POSTURAS} vacio="Continuo" />
          </Campo>
          <Campo etiqueta="Colores">
            <Sel valor={i.colores} onChange={(v) => setI("colores", v)} opciones={COLORES_IMPRESION} />
          </Campo>
          <Campo etiqueta="Caras">
            <Sel valor={i.caras} onChange={(v) => setI("caras", v)} opciones={CARAS} />
          </Campo>
          {Array.from({ length: Number(i.colores) || 0 }, (_, n) => (
            <Campo key={n} etiqueta={`Color ${n + 1}`}>
              <input
                value={i.tintas[n] ?? ""}
                onChange={(ev) => {
                  const tintas = [...i.tintas];
                  tintas[n] = ev.target.value;
                  setI("tintas", tintas);
                }}
                maxLength={40}
                placeholder="Ej.: azul"
                className="input"
              />
            </Campo>
          ))}
          <Campo etiqueta="Caras iguales">
            <Sel valor={i.carasIguales} onChange={(v) => setI("carasIguales", v)} opciones={SI_NO} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Postura">
            <Sel valor={i.postura} onChange={(v) => setI("postura", v)} opciones={POSTURAS_IMPRESION} vacio="Sin definir" />
          </Campo>
          <div className="col-span-2 flex flex-wrap gap-x-5 gap-y-2 sm:col-span-4 lg:col-span-6">
            <Check etiqueta="Taco Reg" valor={i.tacoReg} onChange={(v) => setI("tacoReg", v)} />
            <Check etiqueta="Taco GP" valor={i.tacoGp} onChange={(v) => setI("tacoGp", v)} />
            <Check etiqueta="Info adicional" valor={i.infoAdic} onChange={(v) => setI("infoAdic", v)} />
            <Check etiqueta="Ab 1/Lado" valor={i.abierto1Lado} onChange={(v) => setI("abierto1Lado", v)} />
            <Check etiqueta="Refilado" valor={i.refilado} onChange={(v) => setI("refilado", v)} />
            <Check etiqueta="Otros" valor={i.otros} onChange={(v) => setI("otros", v)} />
          </div>
          <Campo etiqueta="Nota para impresión" ancho="col-span-2 sm:col-span-4 lg:col-span-6">
            <input value={i.nota} onChange={(ev) => setI("nota", ev.target.value)} maxLength={500} className="input" />
          </Campo>
        </Seccion>

        <Seccion titulo="Confección">
          <Campo etiqueta="Confección">
            <Sel valor={c.tipo} onChange={(v) => setC("tipo", v)} opciones={CONFECCIONES_OT} />
          </Campo>
          <Campo etiqueta={i.cilindro.trim() === "" ? "Largo de la bolsa (cm)" : "Largo (vacío: cilindro ÷ bolsas por vuelta)"}>
            <Num
              valor={c.largo}
              onChange={(v) => setC("largo", v)}
              placeholder={
                i.cilindro.trim() !== "" && num(i.cilindro) > 0 ? n2.format(num(i.cilindro) / (num(i.posturas) || 1)) : undefined
              }
            />
          </Campo>
          <Campo etiqueta="Abierto">
            <Sel valor={c.abierto} onChange={(v) => setC("abierto", v)} opciones={ABIERTOS} vacio="No" />
          </Campo>
          <Campo etiqueta="Refilado">
            <Sel valor={c.refilado} onChange={(v) => setC("refilado", v)} opciones={REFILADOS} vacio="No" />
          </Campo>
          <Campo etiqueta="Perforación">
            <Sel valor={c.perforacion} onChange={(v) => setC("perforacion", v)} opciones={PERFORACIONES} vacio="No" />
          </Campo>
          <Campo etiqueta="Adhesivo">
            <Sel valor={c.adhesivo} onChange={(v) => setC("adhesivo", v)} opciones={ADHESIVOS} vacio="No" />
          </Campo>
          <Campo etiqueta="Ultrasonido">
            <Sel valor={c.ultrasonido} onChange={(v) => setC("ultrasonido", v)} opciones={SI_NO} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Troquelado">
            <Sel valor={c.troquelado} onChange={(v) => setC("troquelado", v)} opciones={SI_NO} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Troquel manual">
            <Sel valor={c.troquelManual} onChange={(v) => setC("troquelManual", v)} opciones={SI_NO} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Pista">
            <Sel valor={c.pista} onChange={(v) => setC("pista", v)} opciones={PISTAS} />
          </Campo>
          <Campo etiqueta="Nota para confección" ancho="col-span-2 sm:col-span-4 lg:col-span-6">
            <input value={c.nota} onChange={(ev) => setC("nota", ev.target.value)} maxLength={500} className="input" />
          </Campo>
        </Seccion>

        <Seccion titulo="Embalaje">
          <Campo etiqueta="Tipo">
            <Sel valor={b.tipo} onChange={(v) => setB("tipo", v)} opciones={TIPOS_EMBALAJE} />
          </Campo>
          <Campo etiqueta="Funda (texto)">
            <input value={b.funda} onChange={(ev) => setB("funda", ev.target.value)} className="input" />
          </Campo>
          <Campo etiqueta="Medida de funda">
            <Sel valor={b.fundaMedida} onChange={(v) => setB("fundaMedida", v)} opciones={FUNDAS} vacio="Sin definir" />
          </Campo>
          <Campo etiqueta="Pallet">
            <Sel valor={b.pallet} onChange={(v) => setB("pallet", v)} opciones={PALLETS} vacio="Sin definir" />
          </Campo>
          <div className="flex items-end pb-2">
            <Check etiqueta="Envío por transporte" valor={b.envioTransporte} onChange={(v) => setB("envioTransporte", v)} />
          </div>
        </Seccion>

        <section className="grid grid-cols-1 gap-3 rounded-btn border border-line p-4 md:grid-cols-3">
          <Campo etiqueta="Nota">
            <textarea value={f.nota} onChange={(ev) => set("nota", ev.target.value)} rows={3} className="input" />
          </Campo>
          <Campo etiqueta="Observaciones">
            <textarea value={f.observaciones} onChange={(ev) => set("observaciones", ev.target.value)} rows={3} className="input" />
          </Campo>
          <Campo etiqueta="Muestra">
            <textarea value={f.muestra} onChange={(ev) => set("muestra", ev.target.value)} rows={3} className="input" />
          </Campo>
        </section>

        <details className="rounded-btn border border-line p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-brand">
            Rendimientos (solo cambiá esto si la máquina rinde distinto)
          </summary>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Campo etiqueta="Kg por hora (extrusión)">
              <Num valor={r.kgPorHoraExtrusion} onChange={(v) => setR("kgPorHoraExtrusion", v)} />
            </Campo>
            <Campo etiqueta="Min. montaje por color">
              <Num valor={r.minPorColorMontaje} onChange={(v) => setR("minPorColorMontaje", v)} />
            </Campo>
            <Campo etiqueta="Min. cada 1000 m por cara">
              <Num valor={r.minPorCaraCada1000m} onChange={(v) => setR("minPorCaraCada1000m", v)} />
            </Campo>
            <Campo etiqueta="Unid. por minuto (confección)">
              <Num valor={r.unidPorMinutoConfeccion} onChange={(v) => setR("unidPorMinutoConfeccion", v)} />
            </Campo>
            <Campo etiqueta="Unid. paquete individual">
              <Num valor={r.unidPaqueteInd} onChange={(v) => setR("unidPaqueteInd", v)} />
            </Campo>
            <Campo etiqueta="Unid. paquete grande">
              <Num valor={r.unidPaqueteGde} onChange={(v) => setR("unidPaqueteGde", v)} />
            </Campo>
          </div>
        </details>
      </div>

      <aside
        className="w-full shrink-0 rounded-btn border border-line bg-tint p-4 lg:sticky lg:top-6 lg:w-80"
        aria-live="polite"
      >
        <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-foreground/70">Resumen calculado</p>
        {calculo ? <Resumen c={calculo} /> : <p className="text-sm">{mensaje}</p>}
        <button type="submit" disabled={!parsed.success || pending} className="btn btn-primary mt-4 w-full disabled:opacity-50">
          {pending ? "Guardando…" : ordenId !== undefined ? "Guardar cambios" : "Guardar OT"}
        </button>
      </aside>
    </form>
  );
}
