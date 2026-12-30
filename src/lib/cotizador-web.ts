import { z } from "zod";
import { formatearCuit, validarCuit } from "./cuit";
import { armarDescripcion } from "./descripcion-item";
import { calcularItem, precioVenta } from "./pricing/engine";
import {
  METROS_POR_DEFECTO,
  PricingError,
  type CategoriaItem,
  type Condicion,
  type ItemEntrada,
  type PegaItem,
  type PerforacionItem,
  type Tarifas,
  type TipoItem,
  type UnidadVenta,
} from "./pricing/types";

/**
 * Cotizador del sitio web (gpbolsas.com.ar). El visitante elige pocas cosas
 * (producto, medida, espesor, impresion, cantidad) y el resto sale del perfil
 * de cada producto, armado con los articulos y ventas reales de iPN
 * (material y micrones mas usados por tipo de bolsa, dic-2026).
 *
 * Puro, sin base ni Next: lo usa el endpoint publico /api/cotizador-web y los tests.
 * Al visitante solo le llega el precio final: nunca las tarifas ni el desglose.
 */

/**
 * El precio web es el de las planillas de la fabrica: 30 dias y "Sin Factura", que suma al costo
 * el IVA de compra del material (referencia fijada por el dueño el 2026-12-30). Va + IVA, como
 * dice el presupuesto del Excel ("NO INCLUYE IVA").
 */
export const CONDICION_WEB: Condicion = "30 dias";
export const CON_FACTURA_WEB = false;

/** Condicion con la que se cotizo un pedido web; los de antes del 2026-12-30 no la traen: iban de contado y con factura. */
export type CondicionPedidoWeb = { condicion?: Condicion; conFactura?: boolean };
export function condicionDePedido(p: CondicionPedidoWeb): { condicion: Condicion; conFactura: boolean } {
  return { condicion: p.condicion ?? "Contado", conFactura: p.conFactura ?? true };
}
/** Rentabilidad del precio web: la misma que propone el editor de presupuestos. */
export const MARGEN_WEB = 0.15;

export const ESPESORES_WEB = ["liviana", "estandar", "reforzada"] as const;
export type EspesorWeb = (typeof ESPESORES_WEB)[number];
export const ETIQUETA_ESPESOR: Record<EspesorWeb, string> = {
  liviana: "Liviana",
  estandar: "Estándar",
  reforzada: "Reforzada",
};

export type PerfilProductoWeb = {
  /** Nombre como en el sitio. */
  nombre: string;
  categoria: CategoriaItem;
  tipo: TipoItem;
  unidadVenta: UnidadVenta;
  material: string;
  colorMaster: string;
  /** Confeccion de la lista del cliente (adicional del cotizador). "" = ninguna. */
  adicional: string;
  perforacion?: PerforacionItem;
  pega?: PegaItem;
  solapa?: boolean;
  /** Micrones por espesor. */
  micrones: Record<EspesorWeb, number>;
  /** Si el cliente puede pedirla impresa con su logo. */
  impresion: boolean;
  /** Medida fija (ancho x largo en cm): el visitante no la elige. */
  medidaFija?: { ancho: number; largo: number };
  /**
   * Medidas que se ofrecen primero, boca x alto en cm, de la mas vendida a la menos
   * (clientes y renglones de ventas_ipn, nov-2024 a nov-2026); en bobinas, el ancho.
   * No limitan: se cotiza cualquier medida.
   */
  medidas: readonly string[];
  /** Bobinas: sin largo, se venden por kilo. */
  sinLargo?: boolean;
};

/**
 * Perfiles por slug del sitio. Micrones: los tres valores mas usados en iPN para
 * ese tipo de bolsa (el del medio es el mas comun). Material: el mas vendido.
 * Todo film que no es transparente cobra el pigmento (dicho por el dueño el 2026-12-30), ver `filmDe`.
 */
export const PRODUCTOS_WEB = {
  "bolsas-tipo-camiseta": {
    nombre: "Bolsas tipo camiseta",
    categoria: "bolsa",
    tipo: "Tubo",
    unidadVenta: "Unid",
    material: "B/D",
    colorMaster: "Cristal",
    adicional: "Camiseta",
    medidas: ["40x50", "50x60", "50x70", "30x40", "60x70"],
    micrones: { liviana: 25, estandar: 40, reforzada: 60 },
    impresion: true,
  },
  "bolsas-tipo-rinon": {
    nombre: "Bolsas tipo riñón",
    categoria: "bolsa",
    tipo: "Ab 1 Lado",
    unidadVenta: "Unid",
    material: "A/D",
    colorMaster: "Natural",
    adicional: "Lateral",
    perforacion: "Riñon",
    medidas: ["30x40", "20x30", "40x50", "25x35", "50x60", "35x45"],
    micrones: { liviana: 50, estandar: 60, reforzada: 80 },
    impresion: true,
  },
  "bolsas-rinon-con-fuelle": {
    nombre: "Bolsas riñón con fuelle",
    categoria: "bolsa",
    tipo: "Fuelle",
    unidadVenta: "Unid",
    material: "A/D",
    colorMaster: "Natural",
    adicional: "Fondo",
    perforacion: "Riñon",
    medidas: ["40x50", "40x40", "50x50"],
    micrones: { liviana: 40, estandar: 50, reforzada: 60 },
    impresion: true,
  },
  "bolsas-ecommerce": {
    nombre: "Bolsas e-commerce",
    categoria: "bolsa",
    tipo: "Ab 1 Lado",
    unidadVenta: "Unid",
    material: "B/D",
    colorMaster: "Bco",
    adicional: "Lateral",
    pega: "Inviolable",
    solapa: true,
    medidas: ["35x45", "45x55", "25x35", "55x65"],
    micrones: { liviana: 50, estandar: 60, reforzada: 70 },
    impresion: true,
  },
  "bolsas-ecommerce-con-frases": {
    nombre: "Bolsas e-commerce con frases genéricas",
    categoria: "bolsa",
    tipo: "Ab 1 Lado",
    unidadVenta: "Unid",
    material: "B/D",
    colorMaster: "Bco",
    adicional: "Lateral",
    pega: "Inviolable",
    solapa: true,
    medidas: ["35x45", "45x55", "25x35"],
    micrones: { liviana: 50, estandar: 60, reforzada: 70 },
    // Las frases ya vienen impresas (1 color, 1 cara); no lleva el logo del cliente.
    impresion: false,
  },
  "bolsas-de-consorcio": {
    nombre: "Bolsas de consorcio",
    categoria: "bolsa",
    tipo: "Tubo",
    unidadVenta: "Unid",
    material: "Rec Tuti",
    colorMaster: "Negro",
    adicional: "Fondo",
    medidas: ["80x110", "60x100", "95x120", "60x110"],
    micrones: { liviana: 45, estandar: 55, reforzada: 60 },
    impresion: false,
  },
  "bolsas-de-residuos": {
    nombre: "Bolsas para residuos",
    categoria: "bolsa",
    tipo: "Tubo",
    unidadVenta: "Unid",
    material: "A/D",
    colorMaster: "Negro",
    adicional: "Fondo",
    medidas: ["50x70", "45x60", "35x40"],
    // Casi todo lo vendido es de 20.
    micrones: { liviana: 15, estandar: 20, reforzada: 25 },
    impresion: false,
  },
  "bobinas-tubo": {
    nombre: "Bobinas tubo",
    categoria: "bobina",
    tipo: "Tubo",
    unidadVenta: "Kg",
    material: "B/D",
    colorMaster: "Cristal",
    adicional: "",
    medidas: ["40", "6", "20", "30", "15", "50"],
    micrones: { liviana: 28, estandar: 40, reforzada: 60 },
    impresion: true,
    sinLargo: true,
  },
  "laminas-separadoras": {
    nombre: "Láminas separadoras",
    categoria: "bolsa",
    tipo: "Lamina",
    unidadVenta: "Unid",
    material: "B/D",
    colorMaster: "Cristal",
    adicional: "",
    medidas: ["20x25"],
    micrones: { liviana: 20, estandar: 25, reforzada: 30 },
    impresion: false,
    medidaFija: { ancho: 20, largo: 25 },
  },
  // Los que siguen no tienen pagina en el sitio: hoy los ofrece solo el asistente.
  "bolsas-de-fondo": {
    nombre: "Bolsas transparentes de fondo",
    categoria: "bolsa",
    tipo: "Tubo",
    unidadVenta: "Unid",
    material: "B/D",
    colorMaster: "Cristal",
    adicional: "Fondo",
    medidas: ["15x25", "20x30", "30x40", "25x40", "40x50", "60x90"],
    micrones: { liviana: 45, estandar: 60, reforzada: 80 },
    impresion: true,
  },
  "bolsas-laterales": {
    nombre: "Bolsas laterales sin manija",
    categoria: "bolsa",
    tipo: "Ab 1 Lado",
    unidadVenta: "Unid",
    material: "B/D",
    colorMaster: "Cristal",
    adicional: "Lateral",
    medidas: ["35x40", "25x38", "30x40", "20x25", "30x30", "25x30"],
    micrones: { liviana: 40, estandar: 60, reforzada: 80 },
    impresion: true,
  },
  "bolsas-con-pega": {
    nombre: "Bolsas laterales con pega",
    categoria: "bolsa",
    tipo: "Ab 1 Lado",
    unidadVenta: "Unid",
    material: "B/D",
    colorMaster: "Cristal",
    adicional: "Lateral",
    pega: "Comun",
    medidas: ["30x40", "25x35", "25x40", "40x45", "35x40", "15x10"],
    micrones: { liviana: 50, estandar: 60, reforzada: 70 },
    impresion: true,
  },
  "bolsas-con-fuelle": {
    nombre: "Bolsas con fuelle sin manija",
    categoria: "bolsa",
    tipo: "Fuelle",
    unidadVenta: "Unid",
    material: "B/D",
    colorMaster: "Cristal",
    adicional: "Fondo",
    medidas: ["20x30", "26x45", "40x50", "60x100", "80x100"],
    micrones: { liviana: 30, estandar: 45, reforzada: 60 },
    impresion: true,
  },
} as const satisfies Record<string, PerfilProductoWeb>;

export type ProductoWeb = keyof typeof PRODUCTOS_WEB;
export const SLUGS_PRODUCTO_WEB = Object.keys(PRODUCTOS_WEB) as [ProductoWeb, ...ProductoWeb[]];

/** Productos con frases ya impresas de fabrica. */
const FRASES_IMPRESAS: ReadonlySet<ProductoWeb> = new Set(["bolsas-ecommerce-con-frases"]);

/** Lo que el cliente puede elegir del film (solo el asistente). El polipropileno lo cotiza Ventas. */
export const MATERIALES_WEB = ["alta_densidad", "baja_densidad", "reciclado"] as const;
export type MaterialWeb = (typeof MATERIALES_WEB)[number];
export const COLORES_WEB = ["transparente", "blanco", "negro", "color"] as const;
export type ColorWeb = (typeof COLORES_WEB)[number];

const MATERIAL_MOTOR: Record<MaterialWeb, string> = { alta_densidad: "A/D", baja_densidad: "B/D", reciclado: "Rec Tuti" };
const ETIQUETA_MATERIAL: Record<string, string> = { "A/D": "alta densidad", "B/D": "baja densidad", "Rec Tuti": "reciclado" };
const ETIQUETA_COLOR: Record<string, string> = { Cristal: "transparente", Natural: "transparente", Bco: "blanco", Negro: "negro", Color: "color" };

/** Pigmento de un film de color: el 7 % que usan las OT de la planta (blancas y negras, dic-2026). */
export const MASTER_PCT_WEB = 0.07;
/** El reciclado ya viene oscuro: lleva 3 % (dicho por el dueño el 2026-12-30). */
export const MASTER_PCT_RECICLADO_WEB = 0.03;
/** Micrones que se cotizan solos: lo vendido en iPN va de 15 a 120. */
export const MICRONES_WEB = { min: 15, max: 120 } as const;

type FilmPedido = { producto: ProductoWeb; espesor: EspesorWeb; micrones?: number; material?: MaterialWeb; color?: ColorWeb; colorDetalle?: string };

/**
 * Material, color y micrones con los que se cotiza: lo que eligio el cliente o, si no, lo del
 * producto. Todo film de color lleva MASTER_PCT_WEB (el reciclado, MASTER_PCT_RECICLADO_WEB), tambien el habitual del producto (la
 * e-commerce blanca, la de consorcio negra).
 */
export function filmDe(p: FilmPedido): { material: string; colorMaster: string; masterPct: number; micrones: number } {
  const perfil: PerfilProductoWeb = PRODUCTOS_WEB[p.producto];
  const material = p.material ? MATERIAL_MOTOR[p.material] : perfil.material;
  const transparente = material === "A/D" ? "Natural" : "Cristal";
  const elegido = { transparente, blanco: "Bco", negro: "Negro", color: "Color" };
  const propio = perfil.colorMaster === "Cristal" || perfil.colorMaster === "Natural" ? transparente : perfil.colorMaster;
  const colorMaster = p.color ? elegido[p.color] : propio;
  const pigmento = material === "Rec Tuti" ? MASTER_PCT_RECICLADO_WEB : MASTER_PCT_WEB;
  return { material, colorMaster, masterPct: colorMaster === transparente ? 0 : pigmento, micrones: p.micrones ?? perfil.micrones[p.espesor] };
}

/** "baja densidad, azul": el film para leer. */
export function textoFilm(p: FilmPedido): { material: string; color: string } {
  const f = filmDe(p);
  return {
    material: ETIQUETA_MATERIAL[f.material] ?? f.material,
    color: f.colorMaster === "Color" && p.colorDetalle ? p.colorDetalle : (ETIQUETA_COLOR[f.colorMaster] ?? f.colorMaster),
  };
}

/** Texto opcional: vacio queda como ausente. */
const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v ? v : undefined))
    .optional();

export const contactoWebSchema = z.object({
  nombre: z.string().trim().min(2, "Escribí tu nombre.").max(80),
  telefono: z
    .string()
    .trim()
    .max(30)
    .refine((t) => t.replace(/\D/g, "").length >= 8, "Escribí un teléfono o WhatsApp válido."),
  empresa: textoOpcional(120),
  email: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v ? v : undefined))
    .pipe(z.email("El email no es válido.").optional()),
  // Con el CUIT se reconoce si ya es cliente (`coincidenciaPorCuit`): tiene que ser uno valido.
  cuit: textoOpcional(20)
    .refine((v) => v === undefined || validarCuit(v), "El CUIT no es válido: son 11 números, como 30-71234567-8. Si no tenés, dejalo vacío.")
    .transform((v) => (v ? formatearCuit(v) : undefined)),
});
export type ContactoWeb = z.infer<typeof contactoWebSchema>;

/** Lo que manda el sitio. Sin contacto solo se cotiza; con contacto ademas se guarda el pedido. */
export const pedidoWebSchema = z
  .object({
    producto: z.enum(SLUGS_PRODUCTO_WEB),
    ancho: z.number().min(5, "El ancho es como mínimo 5 cm.").max(200, "El ancho es como máximo 200 cm."),
    largo: z.number().min(0).max(300, "El largo es como máximo 300 cm."),
    espesor: z.enum(ESPESORES_WEB),
    /** Pedido en micrones: manda sobre `espesor`. */
    micrones: z
      .number()
      .min(MICRONES_WEB.min, `El espesor es como mínimo ${MICRONES_WEB.min} micrones.`)
      .max(MICRONES_WEB.max, `De más de ${MICRONES_WEB.max} micrones lo cotiza Ventas.`)
      .optional(),
    material: z.enum(MATERIALES_WEB).optional(),
    color: z.enum(COLORES_WEB).optional(),
    /** Nombre del color cuando `color` es "color" (azul, rosa). */
    colorDetalle: textoOpcional(40),
    colores: z.number().int().min(0).max(6),
    caras: z.number().int().min(1).max(2),
    cantidad: z.number().positive("La cantidad debe ser mayor a 0.").max(10_000_000),
    comentario: textoOpcional(500),
    contacto: contactoWebSchema.optional(),
  })
  .superRefine((p, ctx) => {
    const perfil: PerfilProductoWeb = PRODUCTOS_WEB[p.producto];
    if (!perfil.sinLargo && !perfil.medidaFija && p.largo < 5) {
      ctx.addIssue({ code: "custom", path: ["largo"], message: "El largo es como mínimo 5 cm." });
    }
    if (perfil.unidadVenta === "Unid" && !Number.isInteger(p.cantidad)) {
      ctx.addIssue({ code: "custom", path: ["cantidad"], message: "La cantidad va sin decimales." });
    }
    if (p.material === "reciclado") {
      if (perfil.material !== "Rec Tuti") {
        ctx.addIssue({ code: "custom", path: ["material"], message: "En reciclado se cotizan solo las bolsas de consorcio; el resto lo ve Ventas." });
      } else if (p.color && p.color !== "negro") {
        ctx.addIssue({ code: "custom", path: ["color"], message: "La reciclada es negra: para otro color va en alta o baja densidad." });
      }
    } else if (!p.material && perfil.material === "Rec Tuti" && p.color && p.color !== "negro") {
      ctx.addIssue({ code: "custom", path: ["material"], message: "Para una de consorcio que no sea negra elegí alta o baja densidad." });
    }
  });
export type PedidoWeb = z.infer<typeof pedidoWebSchema>;

/** Impresion efectiva: los productos sin impresion la ignoran; los de frases traen 1 color en 1 cara. */
function impresionDe(p: Pick<PedidoWeb, "producto" | "colores" | "caras">): { colores: number; caras: number } {
  if (FRASES_IMPRESAS.has(p.producto)) return { colores: 1, caras: 1 };
  const perfil: PerfilProductoWeb = PRODUCTOS_WEB[p.producto];
  if (!perfil.impresion || p.colores === 0) return { colores: 0, caras: 1 };
  return { colores: p.colores, caras: p.caras };
}

/**
 * Bolsa lateral (Ab 1 Lado con confeccion Lateral): el motor, como el Excel, carga
 * "ancho del film (= alto de la bolsa) x ancho de la bolsa". Misma regla que el editor.
 */
function esLateral(perfil: PerfilProductoWeb): boolean {
  return perfil.categoria === "bolsa" && (perfil.adicional === "Lateral" || (perfil.tipo === "Ab 1 Lado" && perfil.adicional !== "Fondo"));
}

/**
 * Item del motor que corresponde al pedido de la web (el mismo que precarga el editor).
 * En la web la medida es como la dice el cliente: ancho (boca) x largo (alto).
 */
export function entradaDesdePedido(p: PedidoWeb): ItemEntrada {
  const perfil: PerfilProductoWeb = PRODUCTOS_WEB[p.producto];
  const bolsa = perfil.medidaFija ?? { ancho: p.ancho, largo: perfil.sinLargo ? 0 : p.largo };
  const medida = esLateral(perfil) ? { ancho: bolsa.largo, largo: bolsa.ancho } : bolsa;
  const { colores, caras } = impresionDe(p);
  const film = filmDe(p);
  return {
    categoria: perfil.categoria,
    tipo: perfil.tipo,
    unidadVenta: perfil.unidadVenta,
    ancho: medida.ancho,
    largo: medida.largo,
    micrones: film.micrones,
    material: film.material,
    masterPct: film.masterPct,
    colorMaster: film.colorMaster,
    // La descripcion dice "Color": cual es va aparte.
    ...(film.colorMaster === "Color" && p.colorDetalle ? { aclaracion: p.colorDetalle } : {}),
    colores,
    caras,
    confeccion: "",
    adicional: perfil.adicional,
    extra: 0,
    margen: MARGEN_WEB,
    perforacion: perfil.perforacion,
    pega: perfil.pega,
    solapa: perfil.solapa,
    metros: METROS_POR_DEFECTO,
    polimero: colores > 0 ? { ancho: medida.ancho, largo: medida.largo || medida.ancho } : undefined,
  };
}

export type CotizacionWeb = {
  /** Precio por unidad (o por kg), + IVA, en CONDICION_WEB. */
  precio: number;
  unidadVenta: UnidadVenta;
  cantidad: number;
  /** precio x cantidad, sin IVA. */
  subtotal: number;
  /** Polimero de impresion, por unica vez (0 si no se imprime). */
  polimero: number;
  /** Minimo de produccion que se le dice al cliente, ya redondeado (bolsas, o kg en bobinas). */
  cantidadTirada: number;
  /** Pide menos de lo que sale de METROS_MINIMOS_WEB de film (sin el redondeo). */
  debajoDelMinimo: boolean;
  /** Descripcion armada como en el presupuesto ("Bs Riñon Ab 1/Lado A/D ... "). */
  descripcion: string;
  entrada: ItemEntrada;
};

const centavos = (n: number) => Math.round(n * 100) / 100;

/**
 * Lo minimo que produce la fabrica: 1000 m de film (confirmado por el dueño el 2026-12-30).
 * Es el mismo de gpbolsas-web (MM_MINIMO en src/scripts/asistente-recorrido.ts), igual que
 * REDONDEO_COMERCIAL: si cambia uno, cambiar el otro.
 * En bolsas es 1000 m dividido lo que ocupa cada bolsa en el film: una de fondo de 20x30
 * da 1000 / 0,30 = 3333. En las laterales el film corre a lo ancho de la bolsa, asi que
 * se divide por la boca (el motor ya las recibe al reves).
 */
export const METROS_MINIMOS_WEB = 1000;

/** El minimo que se dice sube al multiplo del `paso` del primer tramo que lo incluye: 3333 -> 3500. */
export const REDONDEO_COMERCIAL: readonly { hasta: number; paso: number }[] = [
  { hasta: 10_000, paso: 500 },
  { hasta: 50_000, paso: 1_000 },
  { hasta: Infinity, paso: 5_000 },
];

export function redondeoComercial(n: number): number {
  const { paso } = REDONDEO_COMERCIAL.find((t) => n <= t.hasta)!;
  return Math.ceil(n / paso) * paso;
}

/** Bolsas completas o kg (para arriba, enteros) que salen de METROS_MINIMOS_WEB. */
export function cantidadMinima(r: { unidPor1000m: number; kgPor1000m: number }, unidad: UnidadVenta): number {
  const porMetro = (unidad === "Unid" ? r.unidPor1000m : r.kgPor1000m) / 1000;
  if (!(porMetro > 0)) return 0;
  const n = porMetro * METROS_MINIMOS_WEB;
  // El epsilon evita que un 4999,9999999 pierda una bolsa o que un 40,0000001 sume un kilo.
  return unidad === "Unid" ? Math.floor(n + 1e-6) : Math.ceil(n - 1e-6);
}

/** Cotiza el pedido con las tarifas del momento. Lanza PricingError si el motor no puede. */
export function cotizarPedido(p: PedidoWeb, tarifas: Tarifas): CotizacionWeb {
  const entrada = entradaDesdePedido(p);
  const r = calcularItem(entrada, tarifas, { conFactura: CON_FACTURA_WEB });
  const precio = centavos(precioVenta(r, entrada.unidadVenta, CONDICION_WEB));
  if (!(precio > 0)) throw new PricingError("No se pudo calcular el precio de esa bolsa.");
  const minimo = cantidadMinima(r, entrada.unidadVenta);
  return {
    precio,
    unidadVenta: entrada.unidadVenta,
    cantidad: p.cantidad,
    subtotal: centavos(precio * p.cantidad),
    polimero: centavos(r.polimero ?? 0),
    // En kilos no se redondea: son cantidades chicas.
    cantidadTirada: entrada.unidadVenta === "Unid" ? redondeoComercial(minimo) : minimo,
    debajoDelMinimo: p.cantidad < minimo,
    descripcion: armarDescripcion(entrada),
    entrada,
  };
}

/** Resumen corto del pedido para listados ("Bolsas tipo riñón 40x50, estándar, 1 color 1 cara, 5.000 u."). */
export function resumenPedido(
  p: Pick<PedidoWeb, "producto" | "ancho" | "largo" | "espesor" | "micrones" | "material" | "color" | "colorDetalle" | "colores" | "caras" | "cantidad">,
): string {
  const perfil: PerfilProductoWeb = PRODUCTOS_WEB[p.producto];
  const medida = perfil.medidaFija ?? { ancho: p.ancho, largo: p.largo };
  const medidaTexto = perfil.sinLargo ? `${medida.ancho} cm de ancho` : `${medida.ancho}x${medida.largo}`;
  const { colores, caras } = impresionDe(p);
  const impresion = colores === 0 ? "lisa" : `${colores} color${colores > 1 ? "es" : ""} ${caras} cara${caras > 1 ? "s" : ""}`;
  const cantidad = `${p.cantidad.toLocaleString("es-AR")} ${perfil.unidadVenta === "Kg" ? "kg" : "u."}`;
  const espesor = p.micrones ? `${p.micrones.toLocaleString("es-AR")} micrones` : ETIQUETA_ESPESOR[p.espesor].toLowerCase();
  const film = textoFilm(p);
  const elegido = [p.material && film.material, p.color && film.color].filter(Boolean).map((x) => `${x}, `).join("");
  return `${perfil.nombre} ${medidaTexto}, ${espesor}, ${elegido}${impresion}, ${cantidad}`;
}
