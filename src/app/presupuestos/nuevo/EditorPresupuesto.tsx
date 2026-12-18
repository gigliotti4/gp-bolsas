"use client";

import { useActionState, useCallback, useMemo, useState } from "react";
import type { ArticuloEditor } from "@/lib/articulos";
import { aliasDeCliente, numeroClienteIpn, sugerirCodigoArticulo } from "@/lib/articulos-ipn";
import { SelectorCliente } from "@/components/SelectorCliente";
import { ModalNuevoCliente } from "@/components/ModalNuevoCliente";
import type { ClienteCreado } from "@/app/clientes/actions";
import { calcularItem } from "@/lib/pricing/engine";
import { itemSchema, polimeroAPagar, precioCobrado, totalItems, type ItemPayload } from "@/lib/presupuesto-input";
import { numeroDeTexto } from "@/lib/facturacion";
import {
  CONDICIONES,
  METROS_POR_DEFECTO,
  PricingError,
  categoriaDe,
  PEGAS_ITEM,
  PERFORACIONES_ITEM,
  type CategoriaItem,
  type PegaItem,
  type PerforacionItem,
  type Condicion,
  type ItemEntrada,
  type ResultadoItem,
  type TipoItem,
} from "@/lib/pricing/types";
import {
  COLORES_ITEM,
  CONFECCIONES_ITEM,
  TIPOS_ITEM,
  armarDescripcion,
  confeccionCotizador,
  leerDescripcion,
  otrosAdicionales,
  PEGAS_ETIQUETA,
  PERFORACIONES_ETIQUETA,
  perforacionDe,
  tipoDe,
} from "@/lib/descripcion-item";
import type { ContextoPublico } from "@/lib/parametros";
import { guardarPresupuesto, type GuardarState } from "../actions";
import { Copy, Plus, RotateCcw, Trash } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";
import { BuscadorArticulo } from "@/components/BuscadorArticulo";

type ClienteOpcion = {
  id: number;
  razonSocial: string;
  cuit: string | null;
  codigo: string | null;
  nombreFantasia: string | null;
  condicionIva: string | null;
};

type ItemForm = {
  key: number;
  /** true = la descripcion se arma sola con los datos; false = la escribio el usuario o vino de iPN. */
  descripcionAuto: boolean;
  descripcion: string;
  codigoInterno: string;
  cantidad: string;
  /** false = la cantidad sale sola de los metros a producir; true = la escribio el usuario. */
  cantidadManual: boolean;
  /** Metros de film a producir (el "1.000 Mts" del Excel). */
  metros: string;
  unidadVenta: "Unid" | "Kg";
  categoria: CategoriaItem;
  tipo: TipoItem | "";
  ancho: string;
  largo: string;
  metrosBobina: string;
  fuelle: string;
  micrones: string;
  material: string;
  masterPct: string; // en %
  colorMaster: string;
  colores: string;
  caras: string;
  confeccion: string;
  adicional: string;
  /** Extras de confeccion. "" = no. */
  perforacion: PerforacionItem | "";
  pega: PegaItem | "";
  solapa: boolean;
  ultrasonido: boolean;
  refilado: boolean;
  abiertoMedio: boolean;
  aclaracion: string;
  extra: string;
  margen: string; // en %
  /** Medida del diseño impreso, para el polimero. */
  polimeroAncho: string;
  polimeroLargo: string;
};

const nuevoItem = (key: number): ItemForm => ({
  key,
  descripcionAuto: true,
  descripcion: "",
  codigoInterno: "",
  cantidad: "",
  cantidadManual: false,
  metros: String(METROS_POR_DEFECTO),
  unidadVenta: "Unid",
  categoria: "bolsa",
  tipo: "",
  ancho: "",
  largo: "",
  metrosBobina: "",
  fuelle: "",
  micrones: "",
  material: "B/D",
  masterPct: "0",
  colorMaster: "Cristal",
  colores: "0",
  caras: "1",
  confeccion: "",
  adicional: "",
  perforacion: "",
  pega: "",
  solapa: false,
  ultrasonido: false,
  refilado: false,
  abiertoMedio: false,
  aclaracion: "",
  extra: "0",
  margen: "15",
  polimeroAncho: "",
  polimeroLargo: "",
});

/** Numero escrito a la argentina: "12,5", "12.5", "3.333" (= 3333), "1.500,5"; vacio o ilegible -> NaN. */
function num(t: string): number {
  return numeroDeTexto(t) ?? NaN;
}

/** Bolsa lateral: en la medida va primero el ancho del film (alto de la bolsa) y despues el ancho de la bolsa, como en el Excel. */
const esLateralForm = (f: Pick<ItemForm, "categoria" | "tipo" | "adicional">) =>
  f.categoria === "bolsa" && (f.adicional === "Lateral" || (f.tipo === "Ab 1 Lado" && f.adicional !== "Fondo"));

/** Campos con texto que no se entiende como numero (para avisar en vez de ignorarlos). */
function camposIlegibles(f: ItemForm): string[] {
  const campos: [string, string][] = [
    ["la cantidad", f.cantidadManual ? f.cantidad : ""],
    ["los metros a producir", f.metros],
    ["el extra", f.extra],
    ["el margen", f.margen],
    ["el % de master", f.masterPct],
    ["la medida del diseño", f.polimeroAncho],
    ["la medida del diseño", f.polimeroLargo],
  ];
  return [...new Set(campos.filter(([, t]) => t.trim() !== "" && Number.isNaN(num(t))).map(([n]) => n))];
}

/** Numero opcional: vacio -> undefined. */
const opcional = (t: string) => (Number.isNaN(num(t)) ? undefined : num(t));

function entradaDe(f: ItemForm) {
  const bobina = f.categoria === "bobina";
  // En la bobina el largo es opcional: vacio = sin largo (0).
  const largo = bobina && f.largo.trim() === "" ? 0 : num(f.largo);
  return {
    categoria: f.categoria,
    tipo: f.tipo === "" ? undefined : f.tipo,
    unidadVenta: f.unidadVenta,
    ancho: num(f.ancho),
    largo,
    metrosBobina: bobina ? opcional(f.metrosBobina) : undefined,
    fuelle: opcional(f.fuelle),
    micrones: num(f.micrones),
    material: f.material,
    masterPct: (Number.isNaN(num(f.masterPct)) ? 0 : num(f.masterPct)) / 100,
    colorMaster: f.colorMaster,
    colores: Number.isNaN(num(f.colores)) ? 0 : num(f.colores),
    caras: Number.isNaN(num(f.caras)) ? 1 : num(f.caras),
    confeccion: f.confeccion,
    adicional: f.adicional,
    // El riñon es solo de bolsa; los demas extras valen para las dos (bobina troquelada, etc.).
    perforacion: f.perforacion === "" || (bobina && f.perforacion === "Riñon") ? undefined : f.perforacion,
    pega: f.pega === "" ? undefined : f.pega,
    solapa: f.solapa || undefined,
    ultrasonido: f.ultrasonido || undefined,
    refilado: f.refilado || undefined,
    abiertoMedio: (f.categoria === "bolsa" && f.abiertoMedio) || undefined,
    aclaracion: f.aclaracion.trim() || undefined,
    extra: Number.isNaN(num(f.extra)) ? 0 : num(f.extra),
    margen: (Number.isNaN(num(f.margen)) ? 0 : num(f.margen)) / 100,
    metros: opcional(f.metros),
    polimero:
      f.colores !== "0" && num(f.polimeroAncho) > 0 && num(f.polimeroLargo) > 0
        ? { ancho: num(f.polimeroAncho), largo: num(f.polimeroLargo) }
        : undefined,
  };
}

/** Descripcion armada con los datos; vacia mientras falten las medidas. */
function descripcionArmada(f: ItemForm): string {
  const e = entradaDe(f) as ItemEntrada;
  if (!(e.ancho > 0) || !(e.micrones > 0) || Number.isNaN(e.largo)) return "";
  return armarDescripcion(e);
}

function aPayload(f: ItemForm): unknown {
  return {
    descripcion: f.descripcionAuto ? descripcionArmada(f) : f.descripcion,
    codigoInterno: f.codigoInterno,
    // La cantidad automatica se completa despues de calcular (sale de los metros).
    cantidad: f.cantidadManual && !Number.isNaN(num(f.cantidad)) ? num(f.cantidad) : null,
    entrada: entradaDe(f),
  };
}

type Calculado =
  | { estado: "incompleto"; mensaje: string }
  | { estado: "error"; mensaje: string }
  | { estado: "ok"; payload: ItemPayload; resultado: ResultadoItem; precio: number };

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2 });
const dos = new Intl.NumberFormat("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const cantidadTexto = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

function Campo({ etiqueta, children, ancho }: { etiqueta: string; children: React.ReactNode; ancho?: string }) {
  return (
    <label className={`etiqueta ${ancho ?? ""}`}>
      {etiqueta}
      {children}
    </label>
  );
}

function Desglose({ r, unidadVenta }: { r: ResultadoItem; unidadVenta: "Unid" | "Kg" }) {
  const filas: [string, number][] = [
    ["Material", r.desglose.material],
    ["Fasón de extrusión", r.desglose.fason],
    ["Impresión", r.desglose.impresion],
    ["Master", r.desglose.master],
    ["Confección", r.desglose.confeccion],
    ["Pegado", r.desglose.pegado],
    ["Adicionales", r.desglose.adicionales],
  ];
  const costoUnidad = r.precioUnidad["Costo"];
  const costoKg = r.precioKg["Costo"];
  return (
    <details className="mt-3 text-xs">
      <summary className="cursor-pointer font-semibold text-brand">Ver costos</summary>
      <table className="mt-2 w-full max-w-md">
        <tbody>
          {filas.map(([n, v]) => (
            <tr key={n}>
              <td className="py-0.5">{n}</td>
              <td className="py-0.5 text-right">{peso.format(v)}</td>
            </tr>
          ))}
          <tr className="border-t border-line font-semibold">
            <td className="py-0.5">Total cada 1000 m (con margen y costo fijo)</td>
            <td className="py-0.5 text-right">{peso.format(r.total)}</td>
          </tr>
          <tr>
            <td className="py-0.5">Costo por {unidadVenta === "Unid" ? "unidad" : "kg"}</td>
            <td className="py-0.5 text-right">{peso.format(unidadVenta === "Unid" ? costoUnidad : costoKg)}</td>
          </tr>
        </tbody>
      </table>
    </details>
  );
}

/** Datos para precargar el editor: al duplicar un presupuesto o al editar un borrador. */
export type InicialEditor = {
  /** Si viene, se edita ese presupuesto (borrador); si no, se crea uno nuevo. */
  presupuestoId?: number;
  /** null: todavia sin cliente (pedido del cotizador web). */
  clienteId: number | null;
  /** Pedido web del que sale el presupuesto: al guardar queda marcado como presupuestado. */
  pedidoWebId?: number;
  /** Texto para el alta del cliente (empresa o nombre del pedido web). */
  altaClienteSugerida?: string;
  /** Contacto del pedido web para precargar el alta del cliente. */
  datosClienteSugeridos?: { cuit?: string; telefono?: string; email?: string; contacto?: string; canal?: string };
  condicion: Condicion;
  conFactura: boolean;
  validezDias: number;
  notas: string;
  cobraPolimero: boolean;
  items: { descripcion: string; codigoInterno: string; cantidad: number | null; entrada: ItemEntrada }[];
};

const aTexto = (n: number | undefined) => (n === undefined ? "" : String(n));
const pctTexto = (fraccion: number) => String(Math.round(fraccion * 10000) / 100);

function itemAForm(key: number, it: InicialEditor["items"][number]): ItemForm {
  const e = it.entrada;
  return {
    key,
    // Si la descripcion guardada es la que se arma sola, sigue automatica.
    descripcionAuto: it.descripcion.trim() === "" || it.descripcion === armarDescripcion(e),
    descripcion: it.descripcion,
    codigoInterno: it.codigoInterno,
    cantidad: aTexto(it.cantidad ?? undefined),
    // La cantidad guardada se respeta; sin cantidad, se calcula de los metros.
    cantidadManual: it.cantidad !== null,
    metros: aTexto(e.metros ?? METROS_POR_DEFECTO),
    unidadVenta: e.unidadVenta,
    categoria: categoriaDe(e),
    tipo: tipoDe(e) ?? "",
    ancho: aTexto(e.ancho),
    largo: categoriaDe(e) === "bobina" && e.largo === 0 ? "" : aTexto(e.largo),
    metrosBobina: aTexto(e.metrosBobina),
    fuelle: aTexto(e.fuelle),
    micrones: aTexto(e.micrones),
    material: e.material,
    masterPct: pctTexto(e.masterPct),
    colorMaster: e.colorMaster,
    colores: String(e.colores),
    caras: String(e.caras),
    confeccion: e.confeccion,
    adicional: e.adicional,
    perforacion: perforacionDe(e) ?? "",
    pega: e.pega ?? "",
    solapa: e.solapa ?? false,
    ultrasonido: e.ultrasonido ?? false,
    refilado: e.refilado ?? false,
    abiertoMedio: e.abiertoMedio ?? false,
    aclaracion: e.aclaracion ?? "",
    extra: aTexto(e.extra),
    margen: pctTexto(e.margen),
    polimeroAncho: aTexto(e.polimero?.ancho),
    polimeroLargo: aTexto(e.polimero?.largo),
  };
}

export function EditorPresupuesto({
  clientes,
  contexto,
  inicial,
  articulos = [],
  codigosUsados = [],
  puedeCrearCliente = false,
  clientesConCompras = [],
}: {
  clientes: ClienteOpcion[];
  /** Clientes que ya compraron (presupuesto aceptado o ventas en iPN): no pagan el polimero de nuevo. */
  clientesConCompras?: number[];
  /** Muestra el "+" para dar de alta un cliente sin salir del cotizador (permiso clientes.editar). */
  puedeCrearCliente?: boolean;
  contexto: ContextoPublico;
  inicial?: InicialEditor;
  /** Catalogo de iPN: elegir uno precarga descripcion y codigo interno. */
  articulos?: ArticuloEditor[];
  /** Codigos internos ya usados en otros presupuestos, para no repetir el numero de diseno. */
  codigosUsados?: string[];
}) {
  const [state, action, pending] = useActionState<GuardarState, FormData>(guardarPresupuesto, undefined);
  // Si el servidor avisa que cambio el dolar o los parametros, se usan los nuevos y
  // se conservan aunque la respuesta siguiente (otro error) ya no los traiga.
  const [ctx, setCtx] = useState(contexto);
  if (state?.contextoNuevo && state.contextoNuevo !== ctx) setCtx(state.contextoNuevo);
  const { tarifas } = ctx;

  const [clienteId, setClienteId] = useState(inicial?.clienteId ? String(inicial.clienteId) : "");
  // El polimero se precarga segun el cliente (primera compra) hasta que el usuario lo toca.
  // Al editar se respeta lo guardado; al duplicar se vuelve a mirar si el cliente ya compro.
  const editando = inicial?.presupuestoId !== undefined;
  const [cobraPolimero, setCobraPolimero] = useState(() =>
    editando || inicial?.clienteId === null
      ? (inicial?.cobraPolimero ?? false)
      : inicial
        ? !clientesConCompras.includes(inicial.clienteId)
        : false,
  );
  const [polimeroTocado, setPolimeroTocado] = useState(editando);
  const conCompras = useMemo(() => new Set(clientesConCompras), [clientesConCompras]);
  /** Elige el cliente y, si el usuario no lo toco, precarga el polimero: se cobra en la primera compra. */
  const elegirCliente = useCallback(
    (id: string) => {
      setClienteId(id);
      if (!polimeroTocado && id !== "") setCobraPolimero(!conCompras.has(Number(id)));
    },
    [polimeroTocado, conCompras],
  );
  const [listaClientes, setListaClientes] = useState(clientes);
  // Texto con que se abrio el alta de cliente; null = modal cerrado.
  const [altaCliente, setAltaCliente] = useState<string | null>(null);
  // Cambia al crear un cliente para remontar el buscador con el nuevo ya elegido.
  const [versionSelector, setVersionSelector] = useState(0);
  const cerrarAlta = useCallback(() => setAltaCliente(null), []);
  const clienteCreado = useCallback((c: ClienteCreado) => {
    setListaClientes((prev) => [...prev, c].sort((a, b) => a.razonSocial.localeCompare(b.razonSocial, "es")));
    elegirCliente(String(c.id));
    setVersionSelector((v) => v + 1);
    setAltaCliente(null);
  }, [elegirCliente]);
  const [condicion, setCondicion] = useState<Condicion>(inicial?.condicion ?? "30 dias");
  const [conFactura, setConFactura] = useState(inicial?.conFactura ?? false);
  const [validezDias, setValidezDias] = useState(String(inicial?.validezDias ?? 7));
  const [notas, setNotas] = useState(inicial?.notas ?? "");
  const [items, setItems] = useState<ItemForm[]>(
    inicial && inicial.items.length > 0 ? inicial.items.map((it, i) => itemAForm(i + 1, it)) : [nuevoItem(1)],
  );
  const [siguienteKey, setSiguienteKey] = useState((inicial?.items.length ?? 1) + 1);
  const articuloPorCodigo = (codigo: string) => articulos.find((a) => a.codigo === codigo.trim());
  const nombreCliente = useCallback(
    (id: number) => {
      const c = listaClientes.find((x) => x.id === id);
      return c ? [c.razonSocial, c.nombreFantasia].filter(Boolean).join(" · ") : undefined;
    },
    [listaClientes],
  );
  /** Pone el cliente del presupuesto (remonta el buscador para que muestre el nombre). */
  const usarCliente = (id: number) => {
    elegirCliente(String(id));
    setVersionSelector((v) => v + 1);
  };

  // Codigo sugerido para un diseno nuevo: "NNN-Apodo-NN" con el numero de iPN del cliente.
  const clienteElegido = listaClientes.find((c) => String(c.id) === clienteId);
  const numeroCliente = numeroClienteIpn(clienteElegido?.codigo);
  const sugerencia =
    clienteElegido && numeroCliente !== null
      ? sugerirCodigoArticulo(numeroCliente, aliasDeCliente(clienteElegido), [
          ...articulos.map((a) => a.codigo),
          ...codigosUsados,
          ...items.map((it) => it.codigoInterno),
        ]).codigo
      : null;

  const materiales = Object.keys(tarifas.coefMaterial).filter((k) => k in tarifas.precioMaterialKg);
  const masters = Object.keys(tarifas.masterKg);
  const colores = Object.keys(tarifas.impresionPor1000m).map(Number).sort((a, b) => a - b);
  const confecciones = Object.keys(tarifas.confeccionPor1000u);
  const otros = otrosAdicionales(Object.keys(tarifas.adicional));
  // Colores del film en el orden del cliente, y despues los demas masters cargados (Bio...).
  const coloresFilm = [
    ...COLORES_ITEM.filter((c) => c in tarifas.masterKg),
    ...masters.filter((m) => !(COLORES_ITEM as readonly string[]).includes(m)),
  ];

  const calculados: Calculado[] = useMemo(
    () =>
      items.map((f): Calculado => {
        const ilegibles = camposIlegibles(f);
        if (ilegibles.length > 0) {
          return { estado: "error", mensaje: `No se entiende ${ilegibles.join(", ")}. Escribí solo números, por ejemplo 3.333 o 12,5.` };
        }
        const parsed = itemSchema.safeParse(aPayload(f));
        if (!parsed.success) {
          return { estado: "incompleto", mensaje: parsed.error.issues[0]?.message ?? "Completá los datos del ítem." };
        }
        try {
          const resultado = calcularItem(parsed.data.entrada as ItemEntrada, tarifas, { conFactura });
          // Sin cantidad escrita a mano, la cantidad es la que sale de los metros a producir.
          const sugerida = resultado.cantidadSugerida ?? 0;
          const payload = f.cantidadManual ? parsed.data : { ...parsed.data, cantidad: sugerida > 0 ? sugerida : null };
          return {
            estado: "ok",
            payload,
            resultado,
            precio: precioCobrado(resultado, parsed.data.entrada.unidadVenta, condicion),
          };
        } catch (e) {
          if (e instanceof PricingError) return { estado: "error", mensaje: e.message };
          throw e;
        }
      }),
    [items, tarifas, conFactura, condicion],
  );

  const total = totalItems(calculados.flatMap((c) => (c.estado === "ok" ? [{ cantidad: c.payload.cantidad, precio: c.precio }] : [])));
  const polimeroItems = polimeroAPagar(calculados.flatMap((c) => (c.estado === "ok" ? [c] : [])), true);
  const polimero = cobraPolimero ? polimeroItems : 0;
  const todosOk = calculados.every((c) => c.estado === "ok");
  const listo = todosOk && clienteId !== "";

  const payloadJson = useMemo(
    () =>
      JSON.stringify({
        clienteId: Number(clienteId),
        condicion,
        conFactura,
        validezDias: Number(validezDias),
        notas,
        parametrosId: ctx.parametrosId,
        dolar: ctx.dolar.venta,
        cobraPolimero,
        items: calculados.flatMap((c) => (c.estado === "ok" ? [c.payload] : [])),
      }),
    [clienteId, condicion, conFactura, validezDias, notas, ctx, calculados, cobraPolimero],
  );

  const cambiar = (key: number, patch: Partial<ItemForm>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  /** Agrega un item (vacio o copia de `base`); con `despuesDe` va justo debajo de ese item, si no al final. */
  const agregar = (base?: ItemForm, despuesDe?: number) => {
    const nuevo = { ...(base ?? nuevoItem(0)), key: siguienteKey };
    setItems((prev) => {
      const i = despuesDe === undefined ? -1 : prev.findIndex((it) => it.key === despuesDe);
      return i === -1 ? [...prev, nuevo] : [...prev.slice(0, i + 1), nuevo, ...prev.slice(i + 1)];
    });
    setSiguienteKey((k) => k + 1);
  };
  /** Cambia categoria, tipo o riñón y vuelve a elegir la tarifa de confeccion que les corresponde. */
  const cambiarTipo = (it: ItemForm, patch: Partial<ItemForm>) => {
    const n = { ...it, ...patch };
    cambiar(it.key, { ...patch, confeccion: confeccionCotizador(n.categoria, n.tipo || undefined, n.perforacion === "Riñon", confecciones) });
  };
  /** Al elegir un articulo de iPN: su descripcion y codigo, y los datos que se pueden leer de la descripcion. */
  const desdeArticulo = (it: ItemForm, descripcion: string, codigo: string): Partial<ItemForm> => {
    const d = leerDescripcion(descripcion);
    const txt = (v: number | undefined) => (v === undefined ? undefined : String(v));
    const patch: Partial<ItemForm> = {
      descripcion,
      descripcionAuto: false,
      codigoInterno: codigo,
      categoria: d.categoria,
      ...(d.tipo && { tipo: d.tipo }),
      ...(d.ancho !== undefined && { ancho: txt(d.ancho) }),
      ...(d.largo !== undefined && { largo: txt(d.largo) }),
      ...(d.metrosBobina !== undefined && { metrosBobina: txt(d.metrosBobina) }),
      ...(d.fuelle !== undefined && { fuelle: txt(d.fuelle) }),
      ...(d.micrones !== undefined && { micrones: txt(d.micrones) }),
      ...(d.material && materiales.includes(d.material) && { material: d.material }),
      ...(d.colorMaster && { colorMaster: d.colorMaster }),
      ...(d.colores !== undefined && { colores: txt(d.colores) }),
      ...(d.caras !== undefined && { caras: txt(d.caras) }),
      ...(d.adicional !== undefined && { adicional: d.adicional }),
      perforacion: d.perforacion ?? "",
      pega: d.pega ?? "",
      solapa: d.solapa ?? false,
      ultrasonido: d.ultrasonido ?? false,
      refilado: d.refilado ?? false,
      abiertoMedio: d.abiertoMedio ?? false,
      ...(d.categoria === "bobina" && it.categoria !== "bobina" && { unidadVenta: "Kg" as const }),
    };
    const n = { ...it, ...patch };
    // Una bobina sin largo leido no conserva el largo de antes.
    if (d.categoria === "bobina" && d.largo === undefined) patch.largo = "";
    return { ...patch, confeccion: confeccionCotizador(n.categoria, n.tipo || undefined, n.perforacion === "Riñon", confecciones) };
  };
  const quitar = (key: number) => setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.key !== key) : prev));

  const f = ctx.dolar;
  const fuenteTxt = { bna: "Banco Nación", dolarapi: "respaldo", manual: "valor manual" }[f.fuente];

  return (
    <form action={action} className="flex w-full flex-col gap-6">
      <input type="hidden" name="payload" value={payloadJson} />
      {inicial?.presupuestoId !== undefined && (
        <input type="hidden" name="presupuestoId" value={inicial.presupuestoId} />
      )}
      {inicial?.pedidoWebId !== undefined && <input type="hidden" name="pedidoWebId" value={inicial.pedidoWebId} />}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-btn border border-line bg-tint px-4 py-3 text-sm">
        <span>
          Dólar de cotización: <strong className="text-brand">{peso.format(f.venta)}</strong>
        </span>
        <span className="text-xs">
          Venta · {fuenteTxt}
          {f.fechaFuente && <> · informado {f.fechaFuente}</>}
        </span>
        {f.desactualizado && (
          <span role="alert" className="rounded-btn aviso-atencion px-2 py-0.5 text-xs">
            Dato de más de 24 hs: no se pudo actualizar
          </span>
        )}
      </div>

      {state?.error && (
        <p role="alert" className="rounded-btn aviso-error px-4 py-3 text-sm">
          {state.error}
        </p>
      )}
      {state?.erroresItems?.map((e) => (
        <p key={e.item} role="alert" className="rounded-btn aviso-error px-4 py-3 text-sm">
          Ítem {e.item + 1}: {e.mensaje}
        </p>
      ))}

      <section className="grid grid-cols-1 gap-4 rounded-btn border border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
        <Campo etiqueta="Cliente *" ancho="lg:col-span-2">
          <SelectorCliente
            key={versionSelector}
            clientes={listaClientes}
            value={clienteId}
            onChange={elegirCliente}
            required
            onNuevo={puedeCrearCliente ? setAltaCliente : undefined}
          />
          {puedeCrearCliente && clienteId === "" && inicial?.altaClienteSugerida && (
            <button
              type="button"
              onClick={() => setAltaCliente(inicial.altaClienteSugerida ?? "")}
              className="mt-1 text-left text-xs font-semibold text-brand hover:underline"
            >
              Dar de alta a «{inicial.altaClienteSugerida}» como cliente nuevo
            </button>
          )}
        </Campo>
        <Campo etiqueta="Condición de venta">
          <select value={condicion} onChange={(e) => setCondicion(e.target.value as Condicion)} className="input">
            {CONDICIONES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </Campo>
        <Campo etiqueta="Validez (días)">
          <input value={validezDias} onChange={(e) => setValidezDias(e.target.value)} inputMode="numeric" className="input" />
        </Campo>
        <label className="flex items-center gap-2 text-sm font-semibold text-strong">
          <input type="checkbox" checked={conFactura} onChange={(e) => setConFactura(e.target.checked)} />
          Con factura (el material no suma IVA)
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-strong">
          <input
            type="checkbox"
            checked={cobraPolimero}
            onChange={(e) => {
              setCobraPolimero(e.target.checked);
              setPolimeroTocado(true);
            }}
          />
          Cobrar polímero
          <span className="font-normal text-foreground/70">
            {clienteId === "" ? "" : conCompras.has(Number(clienteId)) ? "(el cliente ya compró)" : "(primera compra)"}
          </span>
        </label>
        <Campo etiqueta="Notas para el presupuesto" ancho="sm:col-span-2 lg:col-span-3">
          <input value={notas} onChange={(e) => setNotas(e.target.value)} className="input" />
        </Campo>
      </section>


      {items.map((it, i) => {
        const c = calculados[i];
        return (
          <section key={it.key} className="rounded-btn border border-line p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base">Ítem {i + 1}</h2>
              <div className="flex gap-1">
                <BotonIcono onClick={() => agregar(it, it.key)} icono={Copy} titulo="Duplicar ítem (la copia queda debajo)" tono="brand" />
                <BotonIcono onClick={() => agregar(undefined, it.key)} icono={Plus} titulo="Agregar ítem vacío debajo" tono="brand" />
                {items.length > 1 && (
                  <BotonIcono onClick={() => quitar(it.key)} icono={Trash} titulo="Quitar ítem" tono="peligro" />
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
              <Campo etiqueta={it.descripcionAuto ? "Descripción (se arma con los datos de abajo)" : "Descripción"} ancho="col-span-2 sm:col-span-3 lg:col-span-4">
                <div className="flex items-center gap-1">
                  <input
                    value={it.descripcionAuto ? descripcionArmada(it) : it.descripcion}
                    placeholder={it.descripcionAuto ? "Completá las medidas" : undefined}
                    onChange={(e) => cambiar(it.key, { descripcion: e.target.value, descripcionAuto: false })}
                    className="input w-full"
                  />
                  {!it.descripcionAuto && (
                    <BotonIcono
                      onClick={() => cambiar(it.key, { descripcionAuto: true })}
                      icono={RotateCcw}
                      titulo="Volver a armar la descripción con los datos"
                      tono="brand"
                    />
                  )}
                </div>
              </Campo>
              <Campo etiqueta="Cód. interno" ancho="col-span-2">
                <input value={it.codigoInterno} onChange={(e) => cambiar(it.key, { codigoInterno: e.target.value })} className="input" />
                {(() => {
                  const codigo = it.codigoInterno.trim();
                  const repetido = codigo === "" ? -1 : items.findIndex((otro) => otro.key !== it.key && otro.codigoInterno.trim() === codigo);
                  if (sugerencia && (codigo === "" || repetido !== -1)) {
                    return (
                      <span className="mt-1 block text-xs font-normal">
                        {codigo === "" ? "Diseño nuevo: " : `Repite el código del ítem ${repetido + 1}. Nuevo: `}
                        <button type="button" onClick={() => cambiar(it.key, { codigoInterno: sugerencia })} className="font-semibold text-brand hover:underline">
                          usar {sugerencia}
                        </button>
                      </span>
                    );
                  }
                  if (codigo === "" && clienteElegido && numeroCliente === null) {
                    return <span className="mt-1 block text-xs font-normal text-foreground/70">El cliente no tiene número de iPN: el código va a mano.</span>;
                  }
                  return null;
                })()}
              </Campo>
              {articulos.length > 0 && (
                // div y no label: dentro hay una lista con opciones clickeables.
                <div className="etiqueta col-span-2 sm:col-span-4 lg:col-span-6">
                  Artículo de iPN (precarga descripción, código y los datos que reconoce)
                  <div className="flex flex-wrap items-center gap-2">
                    <BuscadorArticulo
                      articulos={articulos}
                      clienteId={clienteId}
                      nombreCliente={nombreCliente}
                      onElegir={(a) => {
                        cambiar(it.key, desdeArticulo(it, a.descripcion, a.codigo));
                        // Sin cliente elegido, el del articulo pasa a ser el del presupuesto.
                        if (clienteId === "" && a.clienteId !== null && nombreCliente(a.clienteId)) usarCliente(a.clienteId);
                      }}
                    />
                    {(() => {
                      const a = articuloPorCodigo(it.codigoInterno);
                      return a?.precioLista != null ? (
                        <span className="text-xs text-foreground/70">Precio de lista en iPN: {peso.format(a.precioLista)}</span>
                      ) : null;
                    })()}
                    {(() => {
                      // El articulo es de otro cliente que el elegido: avisar y ofrecer el cambio.
                      const a = articuloPorCodigo(it.codigoInterno);
                      if (!a || a.clienteId === null || clienteId === "" || String(a.clienteId) === clienteId) return null;
                      const nombre = nombreCliente(a.clienteId);
                      if (!nombre) return null;
                      const id = a.clienteId;
                      return (
                        <span className="rounded-btn aviso-atencion px-2 py-0.5 text-xs">
                          Este artículo es de {nombre}.{" "}
                          <button type="button" onClick={() => usarCliente(id)} className="font-semibold hover:underline">
                            Usar ese cliente
                          </button>
                        </span>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* 1. Que es: bolsa o bobina, tipo, color y material. */}
              <Campo etiqueta="Categoría *">
                <select
                  value={it.categoria}
                  onChange={(e) => {
                    const categoria = e.target.value as CategoriaItem;
                    // La bobina arranca vendiéndose por kilo; el riñón es solo de bolsa.
                    cambiarTipo(it, { categoria, ...(categoria === "bobina" ? { unidadVenta: "Kg" as const, ...(it.perforacion === "Riñon" ? { perforacion: "" as const } : {}) } : {}) });
                  }}
                  className="input"
                >
                  <option value="bolsa">Bolsa</option>
                  <option value="bobina">Bobina</option>
                </select>
              </Campo>
              <Campo etiqueta="Tipo">
                <select
                  value={it.tipo}
                  onChange={(e) => {
                    const tipo = e.target.value as TipoItem | "";
                    cambiarTipo(it, { tipo, ...(tipo !== "Fuelle" ? { fuelle: "" } : {}) });
                  }}
                  className="input"
                >
                  <option value="">—</option>
                  {TIPOS_ITEM.map((t) => (
                    <option key={t.valor} value={t.valor}>
                      {t.etiqueta}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Color">
                <select value={it.colorMaster} onChange={(e) => cambiar(it.key, { colorMaster: e.target.value })} className="input">
                  <option value="">Sin color</option>
                  {coloresFilm.map((m) => (
                    <option key={m} value={m}>
                      {m === "Bco" ? "Blanco" : m}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Material">
                <select value={it.material} onChange={(e) => cambiar(it.key, { material: e.target.value })} className="input">
                  {materiales.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="% de master">
                <input value={it.masterPct} onChange={(e) => cambiar(it.key, { masterPct: e.target.value })} inputMode="decimal" className="input" />
              </Campo>
              <Campo etiqueta="Margen (%)">
                <input value={it.margen} onChange={(e) => cambiar(it.key, { margen: e.target.value })} inputMode="decimal" className="input" />
              </Campo>

              {/* 2. Medidas: ancho x largo / micrones. */}
              <Campo
                etiqueta={
                  it.tipo === "Lamina"
                    ? "Ancho de la lámina (cm) *"
                    : esLateralForm(it)
                      ? "Ancho del film = alto de la bolsa (cm) *"
                      : it.abiertoMedio
                        ? "Ancho del film (cm) *"
                        : "Ancho (cm) *"
                }
              >
                <input value={it.ancho} onChange={(e) => cambiar(it.key, { ancho: e.target.value })} inputMode="decimal" className="input" />
              </Campo>
              <Campo etiqueta={it.categoria === "bobina" ? "Largo (cm, opcional)" : esLateralForm(it) ? "Ancho de la bolsa (cm) *" : "Largo (cm) *"}>
                <input value={it.largo} onChange={(e) => cambiar(it.key, { largo: e.target.value })} inputMode="decimal" className="input" />
              </Campo>
              <Campo etiqueta="Micrones *">
                <input value={it.micrones} onChange={(e) => cambiar(it.key, { micrones: e.target.value })} inputMode="decimal" className="input" />
              </Campo>
              {it.tipo === "Fuelle" && (
                <Campo etiqueta="Fuelle (cm)">
                  <input value={it.fuelle} onChange={(e) => cambiar(it.key, { fuelle: e.target.value })} inputMode="decimal" className="input" />
                </Campo>
              )}
              {it.categoria === "bobina" && (
                <Campo etiqueta={it.unidadVenta === "Unid" ? "Metros por bobina *" : "Metros por bobina"}>
                  <input value={it.metrosBobina} onChange={(e) => cambiar(it.key, { metrosBobina: e.target.value })} inputMode="decimal" className="input" />
                </Campo>
              )}

              {/* 3. Impresión: hasta 6 colores, 1 o 2 caras. */}
              <Campo etiqueta="Colores de impresión">
                <select value={it.colores} onChange={(e) => cambiar(it.key, { colores: e.target.value })} className="input">
                  {colores.map((n) => (
                    <option key={n} value={n}>
                      {n === 0 ? "Sin impresión" : n}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Caras impresas">
                <select value={it.caras} onChange={(e) => cambiar(it.key, { caras: e.target.value })} disabled={it.colores === "0"} className="input disabled:opacity-50">
                  <option value="1">1</option>
                  <option value="2">2</option>
                </select>
              </Campo>
              {it.colores !== "0" && (
                <>
                  <Campo etiqueta="Diseño p/ polímero: ancho (cm)">
                    <input value={it.polimeroAncho} onChange={(e) => cambiar(it.key, { polimeroAncho: e.target.value })} inputMode="decimal" className="input" />
                  </Campo>
                  <Campo etiqueta="Diseño p/ polímero: largo (cm)">
                    <input value={it.polimeroLargo} onChange={(e) => cambiar(it.key, { polimeroLargo: e.target.value })} inputMode="decimal" className="input" />
                  </Campo>
                </>
              )}

              {/* 4. Confección. */}
              <Campo etiqueta="Confección">
                <select value={it.adicional} onChange={(e) => cambiar(it.key, { adicional: e.target.value })} className="input">
                  <option value="">Sin confección</option>
                  {CONFECCIONES_ITEM.filter((c) => c.valor in tarifas.adicional).map((c) => (
                    <option key={c.valor} value={c.valor}>
                      {c.etiqueta}
                    </option>
                  ))}
                  {otros.length > 0 && (
                    <optgroup label="Otros adicionales">
                      {otros.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </optgroup>
                  )}
                  {/* Un item viejo puede traer Tubo o Lamina como adicional: se muestra para no perderlo. */}
                  {it.adicional !== "" && !otros.includes(it.adicional) && !CONFECCIONES_ITEM.some((c) => c.valor === it.adicional) && (
                    <option value={it.adicional}>{it.adicional}</option>
                  )}
                </select>
              </Campo>
              <Campo etiqueta="Perforación">
                <select
                  value={it.perforacion}
                  onChange={(e) => cambiarTipo(it, { perforacion: e.target.value as PerforacionItem | "" })}
                  className="input"
                >
                  <option value="">No</option>
                  {PERFORACIONES_ITEM.filter((p) => p !== "Riñon" || it.categoria === "bolsa").map((p) => (
                    <option key={p} value={p}>
                      {PERFORACIONES_ETIQUETA[p]}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Pega">
                <select value={it.pega} onChange={(e) => cambiar(it.key, { pega: e.target.value as PegaItem | "" })} className="input">
                  <option value="">No</option>
                  {PEGAS_ITEM.map((p) => (
                    <option key={p} value={p}>
                      {PEGAS_ETIQUETA[p].replace("Pega ", "")}
                    </option>
                  ))}
                </select>
              </Campo>
              <div className="col-span-2 flex flex-wrap items-end gap-x-5 gap-y-2 pb-2 text-sm font-semibold text-strong">
                {(
                  [
                    ["solapa", "Solapa"],
                    ["ultrasonido", "Ultrasonido"],
                    ["refilado", "Refilado"],
                    ["abiertoMedio", "Abierta al medio (2 por ancho)"],
                  ] as const
                ).map(([campo, etiqueta]) => (
                  <label key={campo} className="flex items-center gap-2">
                    <input type="checkbox" checked={it[campo]} onChange={(e) => cambiar(it.key, { [campo]: e.target.checked })} />
                    {etiqueta}
                  </label>
                ))}
              </div>
              <Campo etiqueta="Tarifa de confección">
                <select value={it.confeccion} onChange={(e) => cambiar(it.key, { confeccion: e.target.value })} className="input">
                  <option value="">Sin tarifa</option>
                  {confecciones.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </Campo>
              <Campo etiqueta="Aclaración (va al final de la descripción)" ancho="col-span-2 sm:col-span-3">
                <input value={it.aclaracion} onChange={(e) => cambiar(it.key, { aclaracion: e.target.value })} maxLength={120} className="input" />
              </Campo>

              {/* 5. Venta. */}
              <Campo etiqueta="Vender por">
                <select value={it.unidadVenta} onChange={(e) => cambiar(it.key, { unidadVenta: e.target.value as "Unid" | "Kg" })} className="input">
                  <option value="Unid">{it.categoria === "bobina" ? "Bobina" : "Unidad"}</option>
                  <option value="Kg">Kilo</option>
                </select>
              </Campo>
              <Campo etiqueta="Metros a producir">
                <input value={it.metros} onChange={(e) => cambiar(it.key, { metros: e.target.value })} inputMode="decimal" className="input" />
              </Campo>
              <Campo etiqueta={`Cantidad (${it.unidadVenta === "Kg" ? "kg" : it.categoria === "bobina" ? "bobinas" : "unidades"})${it.cantidadManual ? "" : " aprox."}`}>
                <div className="flex items-center gap-1">
                  <input
                    value={
                      it.cantidadManual
                        ? it.cantidad
                        : c.estado === "ok" && c.payload.cantidad !== null
                          ? cantidadTexto.format(c.payload.cantidad)
                          : ""
                    }
                    placeholder={it.cantidadManual ? undefined : "Sale de los metros"}
                    onChange={(e) => cambiar(it.key, { cantidad: e.target.value, cantidadManual: true })}
                    inputMode="decimal"
                    className="input w-full"
                  />
                  {it.cantidadManual && (
                    <BotonIcono
                      onClick={() => cambiar(it.key, { cantidadManual: false, cantidad: "" })}
                      icono={RotateCcw}
                      titulo="Volver a calcular la cantidad con los metros"
                      tono="brand"
                    />
                  )}
                </div>
              </Campo>
              <Campo etiqueta="Extra ($ cada 1000 m)">
                <input value={it.extra} onChange={(e) => cambiar(it.key, { extra: e.target.value })} inputMode="decimal" className="input" />
              </Campo>
            </div>

            <div className="mt-4 rounded-btn bg-tint px-4 py-3" aria-live="polite">
              {c.estado === "ok" ? (
                <>
                  <p className="text-sm">
                    Precio por {it.unidadVenta === "Unid" ? "unidad" : "kg"} ({condicion}):{" "}
                    <strong className="text-xl text-brand">{peso.format(c.precio)}</strong>
                    {c.payload.cantidad !== null && (
                      <>
                        {" "}
                        · Total: <strong className="text-strong">{peso.format(c.payload.cantidad * c.precio)}</strong>
                      </>
                    )}
                  </p>
                  {(() => {
                    const r = c.resultado;
                    const metros = c.payload.entrada.metrosBobina;
                    if (it.categoria === "bobina" && metros) {
                      return <p className="mt-1 text-xs">≈ {dos.format((r.kgPor1000m * metros) / 1000)} kg por bobina</p>;
                    }
                    if (it.categoria === "bolsa" && r.unidPor1000m > 0) {
                      return <p className="mt-1 text-xs">≈ {dos.format((r.kgPor1000m / r.unidPor1000m) * 1000)} g por bolsa</p>;
                    }
                    return null;
                  })()}
                  {(c.resultado.polimero ?? 0) > 0 && (
                    <p className="mt-1 text-xs">
                      Polímero del diseño: {peso.format(c.resultado.polimero ?? 0)}
                      {cobraPolimero ? " (se cobra aparte)" : " (no se cobra: destildado arriba)"}
                    </p>
                  )}
                  <Desglose r={c.resultado} unidadVenta={it.unidadVenta} />
                </>
              ) : (
                <p className={`text-sm ${c.estado === "error" ? "text-danger" : ""}`}>{c.mensaje}</p>
              )}
            </div>
          </section>
        );
      })}

      <div>
        <button type="button" onClick={() => agregar()} className="btn btn-secondary">
          + Agregar ítem
        </button>
      </div>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-btn border border-line bg-tint p-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">
            {polimero > 0 ? "Total completo (sin IVA)" : "Total del presupuesto (sin IVA)"}
          </p>
          <p className="text-3xl font-bold text-brand">{peso.format(total + polimero)}</p>
          {polimero > 0 && (
            <p className="text-xs">
              Cotización {peso.format(total)} + polímero {peso.format(polimero)}
            </p>
          )}
          {cobraPolimero && polimeroItems === 0 && items.some((x) => x.colores !== "0") && (
            <p className="text-xs">Para cobrar el polímero cargá la medida del diseño en los ítems impresos.</p>
          )}
          {items.some((_, i) => calculados[i].estado === "ok" && (calculados[i] as { payload: ItemPayload }).payload.cantidad === null) && (
            <p className="text-xs">Los ítems sin cantidad no suman al total.</p>
          )}
        </div>
        <div className="flex flex-col items-end gap-1">
          <button type="submit" disabled={!listo || pending} className="btn btn-primary disabled:opacity-50">
            {pending ? "Guardando…" : inicial?.presupuestoId !== undefined ? "Guardar cambios" : "Guardar presupuesto"}
          </button>
          {!listo && (
            <p className="text-xs">{clienteId === "" ? "Elegí un cliente." : "Completá los datos de todos los ítems."}</p>
          )}
        </div>
      </section>
      {altaCliente !== null && (
        <ModalNuevoCliente
          textoInicial={altaCliente}
          datosIniciales={inicial?.datosClienteSugeridos}
          onCerrar={cerrarAlta}
          onCreado={clienteCreado}
        />
      )}
    </form>
  );
}
