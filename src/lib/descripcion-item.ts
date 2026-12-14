import { categoriaDe, type CategoriaItem, type ItemEntrada, type PegaItem, type PerforacionItem, type TipoItem } from "./pricing/types";

/**
 * Descripcion de un item de presupuesto armada con sus datos, con el esquema
 * que dio el cliente (2026-12-11):
 *
 *   [Bs | Bob] [Tipo] [Color] [Material] de [ancho x largo / mic] - [Sin Imp | Imp Nc/Mc] - [Sin Conf | Conf X + extras]
 *   Bs Tubo Cristal B/D de 25x50/60mic - Imp 2c/1c - Conf Fondo + Riñón
 *   Bob Lámina Natural A/D de 30x500Mts/25mic - Sin Imp - Sin Conf
 *
 * Respuestas de la fabrica (2026-12-14): la medida va ancho x largo / micrones;
 * el riñón es parte de la confeccion; la bobina se vende por kilo o por unidad
 * (la bobina) y se anotan sus metros.
 *
 * "Nc/Mc" es colores/caras (1c/1c = 1 color, 1 cara). Tambien la lectura inversa,
 * de una descripcion de iPN a los datos. Puro: lo usan el editor y sus tests.
 */

export const TIPOS_ITEM: readonly { valor: TipoItem; etiqueta: string }[] = [
  { valor: "Tubo", etiqueta: "Tubo" },
  { valor: "Lamina", etiqueta: "Lámina" },
  { valor: "Fuelle", etiqueta: "Fuelle" },
  { valor: "Ab 1 Lado", etiqueta: "Ab 1 Lado" },
];

/** Confecciones de la lista del cliente; son adicionales del cotizador. "" = sin confeccion. */
export const CONFECCIONES_ITEM: readonly { valor: string; etiqueta: string }[] = [
  { valor: "Camiseta", etiqueta: "Camiseta" },
  { valor: "Fondo", etiqueta: "Fondo" },
  { valor: "Lateral", etiqueta: "Lateral" },
  { valor: "Troquelado", etiqueta: "Troquel" },
];

/** Colores del film en el orden del cliente (son los colores de master del cotizador). */
export const COLORES_ITEM = ["Cristal", "Natural", "Bco", "Negro", "Color"] as const;

export const PERFORACIONES_ETIQUETA: Record<PerforacionItem, string> = { Riñon: "Riñón", Percha: "Percha", Circulo: "Perf. Círculo" };
export const PEGAS_ETIQUETA: Record<PegaItem, string> = { Comun: "Pega Común", Inviolable: "Pega Inviolable" };

/** Adicionales del cotizador que ya no se ofrecen: el tipo (Tubo, Lamina) ahora es un campo propio. */
const ADICIONALES_DE_TIPO = new Set(["Tubo", "Lamina"]);

/** Adicionales que ahora son extras de confeccion (o combinaciones de ellos): no van en "Otros". */
const ADICIONALES_DE_EXTRAS = new Set(["Perforacion", "UltraSonido", "Ultra + Perf", "P01 (Comun)", "P02 (Invio)", "UP-P01", "UP-P02", "Refilado"]);

/** Otros adicionales del cotizador (ultrasonido, perforacion...), fuera de la lista del cliente. */
export function otrosAdicionales(adicionales: readonly string[]): string[] {
  const deLista = new Set(CONFECCIONES_ITEM.map((c) => c.valor));
  return adicionales.filter((a) => !deLista.has(a) && !ADICIONALES_DE_TIPO.has(a) && !ADICIONALES_DE_EXTRAS.has(a));
}

/** Confeccion del cotizador (la tarifa del Excel) que corresponde a la categoria y el tipo. */
const CONFECCION_DE_TIPO: Record<TipoItem, string> = {
  Tubo: "Bs Tubo",
  Fuelle: "Bs C/Fuelle",
  "Ab 1 Lado": "Ab 1/Lado",
  Lamina: "",
};

/** Si tiene riñón, la bolsa usa la tarifa "Bs Riñon" en lugar de la de su tipo. */
export function confeccionCotizador(
  categoria: CategoriaItem,
  tipo: TipoItem | undefined,
  rinon: boolean,
  disponibles: readonly string[],
): string {
  const clave = categoria === "bobina" ? "Bobina" : rinon ? "Bs Riñon" : tipo ? CONFECCION_DE_TIPO[tipo] : "";
  return clave && disponibles.includes(clave) ? clave : "";
}

/** Tipo de un item guardado antes de que existiera el campo, deducido de la confeccion o el adicional. */
export function tipoDe(e: Pick<ItemEntrada, "tipo" | "confeccion" | "adicional">): TipoItem | undefined {
  if (e.tipo) return e.tipo;
  if (e.adicional === "Lamina") return "Lamina";
  if (e.confeccion === "Bs Tubo" || e.adicional === "Tubo") return "Tubo";
  if (e.confeccion === "Bs C/Fuelle" || e.confeccion === "C/Fuelle Americ") return "Fuelle";
  if (e.confeccion === "Ab 1/Lado" || e.confeccion === "Ab 1/L+Ref 4cm") return "Ab 1 Lado";
  return undefined;
}

/** Perforacion del item; en los guardados antes del campo, el riñon sale de `rinon` o de la confeccion "Bs Riñon". */
export function perforacionDe(e: Pick<ItemEntrada, "perforacion" | "rinon" | "confeccion">): PerforacionItem | undefined {
  if (e.perforacion) return e.perforacion;
  if (e.rinon === false) return undefined;
  return e.rinon || e.confeccion === "Bs Riñon" ? "Riñon" : undefined;
}

const ETIQUETA_COLOR: Record<string, string> = { Bco: "Blanco" };
const etiquetaConfeccion = (adicional: string) =>
  CONFECCIONES_ITEM.find((c) => c.valor === adicional)?.etiqueta ?? adicional;

/** 12.5 -> "12,5" (coma decimal, como en iPN). */
const n = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");

/** "40x50/60mic"; en una bobina sin largo, con sus metros como iPN ("15x500Mts/60mic") o solo el ancho ("5/50mic"). */
export function medidaItem(e: Pick<ItemEntrada, "ancho" | "largo" | "micrones" | "metrosBobina">): string {
  const ancho =
    e.largo > 0 ? `${n(e.ancho)}x${n(e.largo)}` : e.metrosBobina ? `${n(e.ancho)}x${n(e.metrosBobina)}Mts` : n(e.ancho);
  return `${ancho}/${n(e.micrones)}mic`;
}

/** Medida para leer en pantalla y PDF: "25 × 50 cm (fuelle 8)", "30 cm × 500 m" o "30 cm". */
export function medidaLegible(e: Pick<ItemEntrada, "ancho" | "largo" | "fuelle" | "metrosBobina">): string {
  const base = e.largo > 0 ? `${n(e.ancho)} × ${n(e.largo)} cm` : e.metrosBobina ? `${n(e.ancho)} cm × ${n(e.metrosBobina)} m` : `${n(e.ancho)} cm`;
  return e.fuelle ? `${base} (fuelle ${n(e.fuelle)})` : base;
}

/** Unidad de venta abreviada: kg, bobina o u. (bolsa). */
export function unidadCorta(e: Pick<ItemEntrada, "unidadVenta" | "categoria" | "confeccion">): string {
  if (e.unidadVenta === "Kg") return "kg";
  return categoriaDe(e) === "bobina" ? "bob." : "u.";
}

export function armarDescripcion(e: ItemEntrada): string {
  const tipo = tipoDe(e);
  // Con fuelle se escribe la medida del fuelle, como en iPN: "Bs F8".
  const tipoTxt =
    tipo === "Fuelle" && e.fuelle && e.fuelle > 0 ? `F${n(e.fuelle)}` : (TIPOS_ITEM.find((t) => t.valor === tipo)?.etiqueta ?? null);
  const color = e.colorMaster ? (ETIQUETA_COLOR[e.colorMaster] ?? e.colorMaster) : null;
  const cabeza = [categoriaDe(e) === "bobina" ? "Bob" : "Bs", tipoTxt, color, e.material].filter(Boolean).join(" ");

  const impresion = e.colores > 0 ? `Imp ${e.colores}c/${e.caras}c` : "Sin Imp";
  const perforacion = perforacionDe(e);
  const partes = [
    e.adicional && !ADICIONALES_DE_TIPO.has(e.adicional) ? etiquetaConfeccion(e.adicional) : null,
    perforacion ? PERFORACIONES_ETIQUETA[perforacion] : null,
    e.pega ? PEGAS_ETIQUETA[e.pega] : null,
    e.solapa ? "Solapa" : null,
    e.ultrasonido ? "Ultrasonido" : null,
    e.refilado ? "Refilado" : null,
    e.abiertoMedio ? "Abierta al medio" : null,
  ].filter(Boolean);
  const confeccion = partes.length > 0 ? `Conf ${partes.join(" + ")}` : "Sin Conf";
  const aclaracion = e.aclaracion?.trim() || null;

  return [`${cabeza} de ${medidaItem(e)}`, impresion, confeccion, aclaracion].filter(Boolean).join(" - ");
}

/** Datos que se pudieron leer de una descripcion; los que no aparecen quedan sin definir. */
export type DatosLeidos = Partial<
  Pick<
    ItemEntrada,
    | "tipo"
    | "ancho"
    | "largo"
    | "metrosBobina"
    | "fuelle"
    | "micrones"
    | "material"
    | "colorMaster"
    | "colores"
    | "caras"
    | "adicional"
    | "perforacion"
    | "pega"
    | "solapa"
    | "ultrasonido"
    | "refilado"
    | "abiertoMedio"
  >
> & { categoria: CategoriaItem };

const numero = (s: string) => Number(s.replace(",", "."));

/**
 * Lee una descripcion de iPN ("Bobina tubo B/D Cristal de 5/50mic - Sin Imp")
 * y devuelve los datos que reconoce, con los nombres del cotizador. Lo que no
 * reconoce lo deja sin definir: el editor conserva lo que ya tenia.
 */
export function leerDescripcion(texto: string): DatosLeidos {
  const t = texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const d: DatosLeidos = { categoria: /^\W*(bob|rollo)/.test(t) ? "bobina" : "bolsa" };

  // Medidas: "40x50/60mic", "15x500Mts/60Mic" (metros de la bobina, no largo), "5/50mic", "6cm/60mic".
  const conLargo = t.match(/(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*x\s*(\d+(?:[.,]\d+)?)\s*(mts?|metros)?\s*\/\s*(\d+(?:[.,]\d+)?)\s*mic/);
  const sinLargo = t.match(/(\d+(?:[.,]\d+)?)\s*(?:cm)?\s*\/\s*(\d+(?:[.,]\d+)?)\s*mic/);
  if (conLargo) {
    d.ancho = numero(conLargo[1]);
    if (conLargo[3]) d.metrosBobina = numero(conLargo[2]);
    else d.largo = numero(conLargo[2]);
    d.micrones = numero(conLargo[4]);
  } else if (sinLargo) {
    d.ancho = numero(sinLargo[1]);
    d.micrones = numero(sinLargo[2]);
  }

  const fuelle = t.match(/\bf\s?(\d{1,2})\b/);
  if (fuelle) d.fuelle = Number(fuelle[1]);

  if (/lamina/.test(t)) d.tipo = "Lamina";
  else if (/\bab\.?\s*\/?\s*1\s*\/?\s*l(ado)?\b/.test(t)) d.tipo = "Ab 1 Lado";
  else if (fuelle || /fuelle/.test(t)) d.tipo = "Fuelle";
  else if (/tubo/.test(t)) d.tipo = "Tubo";

  if (/\bb\s*\/\s*d\b/.test(t)) d.material = "B/D";
  else if (/\ba\s*\/\s*d\b/.test(t)) d.material = "A/D";
  else if (/\bp\s*\/\s*p\b/.test(t)) d.material = "P/P";
  else if (/rec\.?\s*tuti/.test(t)) d.material = "Rec Tuti";
  else if (/rec\.?\s*(bco|blanco)/.test(t)) d.material = "Rec. Bco";
  else if (/\brec\b/.test(t)) d.material = "Rec. Color";

  if (/cristal/.test(t)) d.colorMaster = "Cristal";
  else if (/natural/.test(t)) d.colorMaster = "Natural";
  else if (/\b(bco|blanco|blanca)\b/.test(t)) d.colorMaster = "Bco";
  else if (/\bnegr[oa]\b/.test(t)) d.colorMaster = "Negro";

  const imp = t.match(/(\d)\s*c\s*\/\s*(\d)\s*c\b/);
  if (/sin\s*imp/.test(t)) d.colores = 0;
  else if (imp) {
    d.colores = Number(imp[1]);
    d.caras = Math.min(Math.max(Number(imp[2]), 1), 2);
  }

  if (/ri(n|ñ)on/.test(t)) d.perforacion = "Riñon";
  else if (/percha/.test(t)) d.perforacion = "Percha";
  else if (/circulo|\bperf\b|perforad/.test(t)) d.perforacion = "Circulo";
  if (/(pega|adhesivo)\s*invio/.test(t)) d.pega = "Inviolable";
  else if (/(pega|adhesivo)/.test(t)) d.pega = "Comun";
  if (/solapa/.test(t)) d.solapa = true;
  if (/ultra\s*sonido|ultrasonido/.test(t)) d.ultrasonido = true;
  if (/refilad/.test(t)) d.refilado = true;
  if (/(abiert[oa]|ab\.?)\s*(al\s*)?\/?\s*medio/.test(t)) d.abiertoMedio = true;

  if (/camiseta/.test(t)) d.adicional = "Camiseta";
  else if (/troquel/.test(t)) d.adicional = "Troquelado";
  else if (/conf\w*\.?\s*fondo|\bfondo\b/.test(t)) d.adicional = "Fondo";
  else if (/conf\w*\.?\s*lateral|\blateral\b/.test(t)) d.adicional = "Lateral";
  else if (/sin\s*conf/.test(t)) d.adicional = "";
  return d;
}
