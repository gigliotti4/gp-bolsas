/**
 * Listas fijas de la Orden de Trabajo, tomadas de las validaciones de datos de
 * la hoja "OT Produccion" del Excel. Donde el Excel usa "**" (sin definir) la
 * app guarda null.
 */

export const ESTADOS_OT = ["pendiente", "en_produccion", "terminada", "cancelada"] as const;
export type EstadoOt = (typeof ESTADOS_OT)[number];
export const ETIQUETA_ESTADO_OT: Record<EstadoOt, string> = {
  pendiente: "Pendiente",
  en_produccion: "En producción",
  terminada: "Terminada",
  cancelada: "Cancelada",
};
/** Estados en los que la OT todavia se puede editar. */
export const ESTADOS_OT_EDITABLES: readonly EstadoOt[] = ["pendiente", "en_produccion"];

// --- Extrusion ---------------------------------------------------------------

/** F14: maquina propia (1 o 2, con accesorios) o extrusor tercero. */
export const MAQUINAS_EXTRUSION = [
  "1",
  "2",
  "1 + MicroPerf",
  "2 + Extruder Banda",
  "Unifilm",
  "Ghi-Plast",
  "Gonza-Plast",
  "Oxi-Plast",
  "Terceros",
  "3",
] as const;
export type MaquinaExtrusion = (typeof MAQUINAS_EXTRUSION)[number];

/** G15. */
export const MATERIALES_OT = ["B/D", "A/D", "P/P", "B/D Rec"] as const;
export type MaterialOt = (typeof MATERIALES_OT)[number];

/**
 * Coeficiente de kg por (cm de ancho x micron x metro / 1000), C1:D5 del Excel.
 * OJO: la OT usa P/P 0.0196 mientras el cotizador usa 0.018; se respeta cada Excel.
 */
// kg = medida (cm) x micrones x metros / 1000 x coef; coef = 2 caras x densidad / 100. Confirmados por el
// dueño el 2026-12-28: B/D 0,0184, A/D 0,0192 y P/P 0,0196. El fuelle no cambia los kilos (se usa la medida tal cual).
export const COEF_MATERIAL_OT: Record<MaterialOt, number> = {
  "B/D": 0.0184,
  "A/D": 0.0192,
  "P/P": 0.0196,
  "B/D Rec": 0.0184,
};

/** D23. "Color" lleva el nombre aparte (amarillo, rosa, "RosaF1761"): se uso en 2026. */
export const COLORES_FILM = ["Cristal", "Natural", "Blanco", "Negro", "Color"] as const;
export type ColorFilm = (typeof COLORES_FILM)[number];

/** D25: tipo de bobina; los numeros son fuelle en cm (los que se usaron en las OT de 2026). */
export const BOBINA_TIPOS = ["Tubo", "Ab 1/Lado", "Lamina", "F/Americ", "2", "3", "4", "5", "6", "7", "8", "9", "10", "12", "15", "18", "20"] as const;
export type BobinaTipo = (typeof BOBINA_TIPOS)[number];

/** D27: caras tratadas. */
export const TRATADOS = ["1", "2"] as const;
export type Tratado = (typeof TRATADOS)[number];

/** G27: sugerencias de % de master. */
export const PCT_MASTER_SUGERIDOS = [0, 3, 5, 7];

/** B65: grado de polietileno a utilizar. */
export const GRADOS_MASTER = ["Thermo 203", "207", "220", "NG7000"] as const;
export type GradoMaster = (typeof GRADOS_MASTER)[number];

// --- Impresion ---------------------------------------------------------------

/** K15: sugerencias de cilindro en cm (acepta cualquier numero). */
export const CILINDROS_SUGERIDOS = [25, 30, 35, 40, 45, 50, 60, 70];

/** O17: bolsas por vuelta de cilindro. null = "Continuo". */
export const POSTURAS = [1, 2, 3, 4] as const;

/** K19. */
export const COLORES_IMPRESION = [0, 1, 2, 3, 4, 5, 6] as const;

/** N19. */
export const CARAS = [1, 2] as const;

/** J27. */
export const POSTURAS_IMPRESION = ["Polisol", "Apaisado", "Apaisado + Ref 4Cm", "Sin Impresión"] as const;
export type PosturaImpresion = (typeof POSTURAS_IMPRESION)[number];

// --- Confeccion --------------------------------------------------------------

/** K43. Camiseta y Fondo Sin Soldar se usaron en las OT de 2026 aunque no estaban en la lista del Excel. */
export const CONFECCIONES_OT = ["Fondo", "Lateral", "Troquelado", "Camiseta", "Fondo Sin Soldar", "Sin Confeccion"] as const;
export type ConfeccionOt = (typeof CONFECCIONES_OT)[number];

export const REFILADOS = ["4 Cm"] as const;
/** "Extrusora": el film ya sale abierto de la extrusora (OT de 2026). */
export const ABIERTOS = ["1/Lado", "Medio", "Extrusora"] as const;
export type Abierto = (typeof ABIERTOS)[number];
export const PERFORACIONES = ["Riñon", "Circulo", "Percha"] as const;
export const ADHESIVOS = ["Comun", "Inviolable"] as const;
export const SI_NO = ["Si", "No"] as const;
export const PISTAS = ["Simple", "Doble"] as const;
export type Pista = (typeof PISTAS)[number];

// --- Embalaje ----------------------------------------------------------------

export const TIPOS_EMBALAJE = ["Bolsa", "Bob"] as const;
export type TipoEmbalaje = (typeof TIPOS_EMBALAJE)[number];
export const FUNDAS = ["40x50", "40x65", "Bs Grumo"] as const;
export const PALLETS = ["Comun", "Norm. -20", "Norm. +20", "Bim Plastico"] as const;

// --- Rendimientos ------------------------------------------------------------

export interface Rendimientos {
  /** B68: kg por hora de la extrusora. */
  kgPorHoraExtrusion: number;
  /** Q37: minutos de montaje por color. */
  minPorColorMontaje: number;
  /** Q38: minutos de impresion cada 1000 m, por cara. */
  minPorCaraCada1000m: number;
  /** I57: unidades por minuto en confeccion (por pista). */
  unidPorMinutoConfeccion: number;
  /** N63: unidades por paquete individual. */
  unidPaqueteInd: number;
  /** N66: unidades por paquete grande. */
  unidPaqueteGde: number;
}

/** Valores de la planilla. Cada OT guarda su copia para poder reproducirse. */
export const RENDIMIENTOS_DEFECTO: Rendimientos = {
  kgPorHoraExtrusion: 35,
  minPorColorMontaje: 10,
  minPorCaraCada1000m: 40,
  unidPorMinutoConfeccion: 50,
  unidPaqueteInd: 100,
  unidPaqueteGde: 3000,
};

/** E73: fecha de entrega = fecha + 15 dias. */
export const DIAS_ENTREGA_DEFECTO = 15;
/** G25. */
export const PCT_LINEAL_DEFECTO = 50;

// --- Produccion por sectores -------------------------------------------------

/** Sectores de la fabrica, en el orden en que pasa una OT. */
export const SECTORES = ["extrusion", "impresion", "confeccion"] as const;
export type Sector = (typeof SECTORES)[number];
export const ETIQUETA_SECTOR: Record<Sector, string> = {
  extrusion: "Extrusión",
  impresion: "Impresión",
  confeccion: "Confección",
};

/** Estado de una etapa de la OT en un sector. */
export const ESTADOS_ETAPA = ["pendiente", "en_curso", "pausada", "terminada"] as const;
export type EstadoEtapa = (typeof ESTADOS_ETAPA)[number];
export const ETIQUETA_ESTADO_ETAPA: Record<EstadoEtapa, string> = {
  pendiente: "En cola",
  en_curso: "En curso",
  pausada: "Pausada",
  terminada: "Terminada",
};

/** Unidad en la que el operario carga lo producido al terminar. */
export const UNIDADES_PRODUCIDO = ["kg", "m", "unidades"] as const;
export type UnidadProducido = (typeof UNIDADES_PRODUCIDO)[number];
export const ETIQUETA_UNIDAD: Record<UnidadProducido, string> = { kg: "kg", m: "metros", unidades: "unidades" };
/** Que unidades acepta cada sector; la primera es la sugerida. */
export const UNIDADES_POR_SECTOR: Record<Sector, readonly UnidadProducido[]> = {
  extrusion: ["kg"],
  impresion: ["m", "kg"],
  confeccion: ["unidades", "kg"],
};
