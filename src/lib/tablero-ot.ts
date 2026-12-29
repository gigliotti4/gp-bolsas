/**
 * Tableros kanban de las OT, con las columnas que la planta usaba en Asana
 * (relevadas el 2026-12-28). Puro: lo comparten la pagina y los tests.
 *
 * En los sectores la columna sale sola de los datos de la OT (material, color
 * y ancho en extrusion; colores en impresion; tipo en confeccion) y la tarjeta
 * pasa de tablero cuando la tablet termina la etapa. Como en Asana, se puede
 * arrastrar a otra columna del mismo tablero: la elegida a mano se guarda por
 * sector (`ordenes_trabajo.columnas_tablero`). En Administracion la columna es
 * el estado de la OT ya terminada (`estado_admin`).
 */
import type { OtCalculo } from "./ot/calculo";
import { anchoFinalBobina } from "./ot/formato";
import type { OtDatos } from "./ot/input";
import type { EstadoEtapa, Sector } from "./ot/opciones";

export const TABLEROS = ["extrusion", "impresion", "confeccion", "administracion"] as const;
export type Tablero = (typeof TABLEROS)[number];

export const ETIQUETA_TABLERO: Record<Tablero, string> = {
  extrusion: "Extrusión",
  impresion: "Impresión",
  confeccion: "Confección",
  administracion: "Administración",
};

/** Estado de la OT despues de produccion (columnas de Administracion en Asana). */
export const ESTADOS_ADMIN = ["terminado", "facturado", "programada", "transporte", "recepcion", "finalizado", "stock_rack"] as const;
export type EstadoAdmin = (typeof ESTADOS_ADMIN)[number];

export const ETIQUETA_ESTADO_ADMIN: Record<EstadoAdmin, string> = {
  terminado: "Terminado en producción",
  facturado: "Facturado y avisado al cliente",
  programada: "Con fecha de entrega programada",
  transporte: "Transporte vía cargo",
  recepcion: "Recepción",
  finalizado: "Finalizado",
  stock_rack: "Stock en rack",
};

/** Las finalizadas se acumulan (en Asana pasaban de 100): el tablero muestra las de los ultimos dias. */
export const DIAS_FINALIZADAS = 30;

/** Ancho del film (cm) desde el que va en la columna "40 a 70"; mas angosto, "05 a 40" (40 cm justos van en "40 a 70", decidido el 2026-12-28). */
export const ANCHO_GRANDE_DESDE = 40;

export type Columna = { id: string; titulo: string };

const PENDIENTE: Columna = { id: "pendiente", titulo: "Pendiente revisión" };
const EN_PAUSA: Columna = { id: "pausa", titulo: "En pausa" };

const COLUMNAS: Record<Tablero, Columna[]> = {
  extrusion: [
    PENDIENTE,
    { id: "bd-cristal-chico", titulo: "B/D Cristal (05 a 40)" },
    { id: "bd-cristal-grande", titulo: "B/D Cristal (40 a 70)" },
    { id: "bd-color-chico", titulo: "B/D Color (05 a 40)" },
    { id: "bd-color-grande", titulo: "B/D Color (40 a 70)" },
    { id: "ad-natural", titulo: "A/D Natural" },
    { id: "ad-color", titulo: "A/D Color" },
    { id: "bd-rec", titulo: "B/D Rec" },
    { id: "pp", titulo: "P/P" },
    { id: "terceros", titulo: "Extrusión terceros" },
  ],
  impresion: [
    { id: "c1", titulo: "Impresión 1 color" },
    { id: "c2", titulo: "Impresión 2 colores" },
    { id: "c3", titulo: "Impresión 3 colores" },
    { id: "c4", titulo: "Impresión 4 colores" },
    { id: "c5", titulo: "Impresión 5 colores" },
    { id: "c6", titulo: "Impresión 6 colores" },
    { id: "terceros", titulo: "Impresión terceros" },
    EN_PAUSA,
  ],
  confeccion: [
    { id: "fondo", titulo: "Confección fondo" },
    { id: "lateral", titulo: "Confección lateral" },
    { id: "troquel", titulo: "Troquel / Camiseta" },
  ],
  administracion: ESTADOS_ADMIN.map((e) => ({ id: e, titulo: ETIQUETA_ESTADO_ADMIN[e] })),
};

export function columnasDe(t: Tablero): Columna[] {
  return COLUMNAS[t];
}

/** Columna de extrusion: por material, color del film y ancho; lo de un tercero, aparte. */
export function columnaExtrusion(d: OtDatos, tercero: boolean): string {
  if (tercero) return "terceros";
  const e = d.extrusion;
  const material = e.material ?? "B/D";
  if (material === "P/P") return "pp";
  if (material === "B/D Rec") return "bd-rec";
  // Natural cuenta como cristal en baja (sin pigmento) y es la columna propia de alta.
  const sinPigmento = e.color === null || e.color === "Cristal" || e.color === "Natural";
  if (material === "A/D") return sinPigmento ? "ad-natural" : "ad-color";
  const tam = e.medida < ANCHO_GRANDE_DESDE ? "chico" : "grande";
  return `bd-${sinPigmento ? "cristal" : "color"}-${tam}`;
}

/** La OT se imprime afuera: la maquina impresora dice "Terceros" ("Terceros (Sarratea)"). */
export function impresionDeTercero(d: OtDatos): boolean {
  return /tercero/i.test(d.impresion.maquina ?? "");
}

/** Columna de impresion: por cantidad de colores; la de un tercero, aparte; parada, en pausa. */
export function columnaImpresion(d: OtDatos, estado: EstadoEtapa): string {
  if (estado === "pausada") return "pausa";
  if (impresionDeTercero(d)) return "terceros";
  return `c${Math.min(6, Math.max(1, d.impresion.colores))}`;
}

/** Columna de confeccion: por tipo de maquina. */
export function columnaConfeccion(d: OtDatos): string {
  switch (d.confeccion.tipo) {
    case "Lateral":
      return "lateral";
    case "Troquelado":
    case "Camiseta":
      return "troquel";
    default:
      return "fondo";
  }
}

/** Columna elegida a mano en cada tablero de sector (`ordenes_trabajo.columnas_tablero`). */
export type ColumnasManuales = Partial<Record<Sector, string>>;

/**
 * Columnas que salen del estado y no se eligen a mano: "Pendiente revision" (la
 * OT no paso a produccion) y "En pausa" (la etapa esta pausada en la tablet).
 */
export const COLUMNAS_DE_ESTADO = ["pendiente", "pausa"] as const;

function esDeEstado(id: string): boolean {
  return (COLUMNAS_DE_ESTADO as readonly string[]).includes(id);
}

/** Se puede soltar ahi una tarjeta: es una columna de ese tablero de sector y no sale del estado. */
export function columnaElegible(tablero: Sector, id: string): boolean {
  return !esDeEstado(id) && COLUMNAS[tablero].some((c) => c.id === id);
}

/**
 * La columna en la que se ve la tarjeta: la elegida a mano si sigue siendo
 * valida; si no, la automatica. Pendiente y en pausa mandan sobre la elegida.
 */
export function columnaVisible(tablero: Sector, automatica: string, manual: string | null | undefined): string {
  if (esDeEstado(automatica) || !manual || !columnaElegible(tablero, manual)) return automatica;
  return manual;
}

/** Se puede arrastrar desde esa columna (no desde las que salen del estado). */
export function sePuedeArrastrarDesde(tablero: Tablero, columna: string): boolean {
  return tablero === "administracion" || !esDeEstado(columna);
}

export function tituloColumna(t: Tablero, id: string): string {
  return COLUMNAS[t].find((c) => c.id === id)?.titulo ?? id;
}

export function esEstadoAdmin(v: unknown): v is EstadoAdmin {
  return typeof v === "string" && (ESTADOS_ADMIN as readonly string[]).includes(v);
}

/** Una OT terminada sin estado de administracion cae en "Terminado en produccion". */
export function columnaAdministracion(estadoAdmin: string | null): EstadoAdmin {
  return esEstadoAdmin(estadoAdmin) ? estadoAdmin : "terminado";
}

/**
 * Sector en el que esta la OT: el de su primera etapa sin terminar (la secuencia
 * es fija, asi que es la que se esta haciendo o la proxima). Null si no hay.
 */
export function sectorActual(etapas: readonly { sector: Sector; estado: EstadoEtapa; orden: number }[]): Sector | null {
  const abierta = [...etapas].sort((a, b) => a.orden - b.orden).find((e) => e.estado !== "terminada");
  return abierta?.sector ?? null;
}

/**
 * Descripcion corta con el formato que usaban en Asana:
 * "Bs Tubo Cristal B/D de 35x50/100mic - Imp 3c". Lo que falta se omite. En una
 * bobina el ancho es el del film y, si el trabajo dice otro, va tambien el final:
 * "Bob Lamina Cristal B/D film 57/70mic, final 54 cm - Imp 3c".
 */
export function descripcionTarjeta(d: OtDatos, c: OtCalculo, trabajo = ""): string {
  const e = d.extrusion;
  const esBobina = d.embalaje.tipo === "Bob";
  const tipo = e.bobinaTipo === null ? null : /^\d+$/.test(e.bobinaTipo) ? `F${e.bobinaTipo}` : e.bobinaTipo;
  const color = e.color === "Color" ? e.colorDetalle?.trim() || "Color" : e.color;
  const n = (v: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 }).format(v);
  const final = anchoFinalBobina(d, trabajo);
  const medida = esBobina
    ? `film ${n(e.medida)}/${n(e.micronaje)}mic${final !== null ? `, final ${n(final)} cm` : ""}`
    : `de ${c.largo ? `${n(c.ancho)}x${n(c.largo)}` : n(e.medida)}/${n(e.micronaje)}mic`;
  const partes = [esBobina ? "Bob" : "Bs", tipo, color, e.material, medida].filter(Boolean);
  const i = d.impresion;
  const imp = i.colores > 0 ? `Imp ${i.colores}c${i.caras === 2 ? `/${i.colores}c` : ""}` : "Sin imp";
  return `${partes.join(" ")} - ${imp}`;
}

/** "2026-12-067" → "12-067", como numeraban las tareas en Asana. */
export function numeroCorto(numero: string): string {
  const m = /^\d{4}-(\d{2}-\d+)$/.exec(numero);
  return m ? m[1] : numero;
}

/** Busca por numero, cliente o descripcion, sin tildes ni mayusculas. */
export function coincideBusqueda(texto: string, campos: readonly (string | null)[]): boolean {
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const q = norm(texto.trim());
  if (!q) return true;
  return campos.some((c) => c !== null && norm(c).includes(q));
}
