/**
 * Lectura de las tareas de Asana de la planta (una tarea = una OT) y armado de
 * los datos de la OT. Puro, con tests: lo usa la sincronizacion
 * (`sincronizar.ts`), que corre en el servidor cada 5 minutos.
 *
 * Asana es el origen (decidido el 2026-12-28): cada tarea nueva crea su OT, los
 * cambios se copian mientras la OT no arranco en la tablet y mover la tarjeta de
 * columna la mueve en el tablero. Las reglas salen de la importacion del
 * 2026-12-28, revisada OT por OT contra los PDF:
 * - el titulo es "MM-NNN CLIENTE: descripcion - n/m";
 * - "3C/1C" en el titulo es 3 colores en 1 cara;
 * - en una bolsa lateral el PDF trae "Medida: alto X ancho" y el largo de la OT
 *   (lo que se corta) es el ancho de la bolsa;
 * - el PDF (el Excel de la planta) manda sobre el titulo en medidas y metros.
 */
import { datosVacios, type OtDatos } from "../ot/input";
import { BOBINA_TIPOS, COLORES_FILM, MAQUINAS_EXTRUSION, type Sector } from "../ot/opciones";
import { ESTADOS_ADMIN, ETIQUETA_ESTADO_ADMIN, columnaElegible, columnasDe, type EstadoAdmin } from "../tablero-ot";

/** Los cuatro proyectos de Asana que se sincronizan, en el orden en que pasa la OT. */
export const PROYECTOS_ASANA = ["Extrusión", "Impresión", "Confección", "Administración"] as const;
export type ProyectoAsana = (typeof PROYECTOS_ASANA)[number];

const SECTOR_DE_PROYECTO: Partial<Record<ProyectoAsana, Sector>> = { "Extrusión": "extrusion", "Impresión": "impresion", "Confección": "confeccion" };

/** Lo que trae la API de Asana de cada tarea (solo lo que se usa). */
export type TareaAsana = {
  gid: string;
  nombre: string;
  notas: string;
  completada: boolean;
  creada: string; // ISO
  modificada: string; // ISO
  vence: string | null; // AAAA-MM-DD
  ubicaciones: { proyecto: string; seccion: string }[];
};

export const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9/]+/g, " ").trim();

/** Numero escrito a la argentina ("12.000", "440,50"). */
export function numeroAr(s: string | null | undefined): number | null {
  if (s == null) return null;
  const n = Number(s.trim().replace(/\./g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

// --- Donde esta la tarea ---------------------------------------------------

export type Ubicacion =
  | { tipo: "ignorar"; motivo: string }
  | { tipo: "pendiente" }
  | { tipo: "sector"; sector: Sector; seccion: string; columna: string | null; tercero: boolean }
  | { tipo: "admin"; estadoAdmin: EstadoAdmin };

const SECCIONES_IGNORADAS = ["info importante"];

/** Columna del tablero que corresponde a una seccion de Asana (por el titulo); null = la automatica. */
export function columnaDeSeccion(sector: Sector, seccion: string): string | null {
  const s = normalizar(seccion);
  if (/tercero/.test(s)) return columnaElegible(sector, "terceros") ? "terceros" : null;
  const col = columnasDe(sector).find((c) => normalizar(c.titulo) === s);
  return col && columnaElegible(sector, col.id) ? col.id : null;
}

function estadoAdminDe(seccion: string): EstadoAdmin | null {
  const s = normalizar(seccion);
  return ESTADOS_ADMIN.find((e) => normalizar(ETIQUETA_ESTADO_ADMIN[e]) === s) ?? null;
}

/**
 * Donde esta la tarea: si esta en mas de un proyecto (pasa en Asana), vale el
 * mas avanzado. Las MATRIZ, la "Info importante" y las que no tienen numero de
 * OT no son OT.
 */
export function ubicacionDeTarea(t: Pick<TareaAsana, "nombre" | "ubicaciones">): Ubicacion {
  if (/matriz/i.test(t.nombre)) return { tipo: "ignorar", motivo: "matriz" };
  const propias = t.ubicaciones
    .filter((u) => (PROYECTOS_ASANA as readonly string[]).includes(u.proyecto.trim()))
    .sort((a, b) => PROYECTOS_ASANA.indexOf(b.proyecto.trim() as ProyectoAsana) - PROYECTOS_ASANA.indexOf(a.proyecto.trim() as ProyectoAsana));
  const u = propias[0];
  if (!u) return { tipo: "ignorar", motivo: "fuera de los tableros de producción" };
  if (SECCIONES_IGNORADAS.includes(normalizar(u.seccion))) return { tipo: "ignorar", motivo: `sección ${u.seccion}` };
  const proyecto = u.proyecto.trim() as ProyectoAsana;
  if (proyecto === "Administración") {
    return { tipo: "admin", estadoAdmin: estadoAdminDe(u.seccion) ?? "terminado" };
  }
  const sector = SECTOR_DE_PROYECTO[proyecto]!;
  if (sector === "extrusion" && /pendiente/.test(normalizar(u.seccion))) return { tipo: "pendiente" };
  return { tipo: "sector", sector, seccion: u.seccion.trim(), columna: columnaDeSeccion(sector, u.seccion), tercero: /tercero/i.test(u.seccion) };
}

// --- Titulo y notas ----------------------------------------------------------

export type Titulo = {
  espera: string | null;
  mes: string | null;
  nro: string | null;
  cliente: string;
  descripcion: string;
  colores: number | null;
  caras: 1 | 2;
  confeccion: "Camiseta" | "Troquelado" | "Lateral" | "Fondo" | "Sin Confeccion";
  ancho: number | null;
  largo: number | null;
  micronaje: number | null;
  material: "A/D" | "P/P" | "B/D Rec" | "B/D";
  fuelle: string | null;
  lamina: boolean;
  abierto1Lado: boolean;
};

export function leerTitulo(nombre: string): Titulo {
  const m = /^\s*(?:\((.*?)\)\s*)?(\d{2})-(\d{3})\s*[-:]*\s*(.*?)\s*:\s*(.*)$/.exec(nombre);
  let espera: string | null = null, mes: string | null = null, nro: string | null = null, cliente = "", desc = nombre;
  if (m) {
    espera = m[1] ?? null;
    mes = m[2];
    nro = m[3];
    cliente = m[4];
    desc = m[5];
  } else {
    const mm = /^\s*(.*?)\s*:\s*(.*)$/.exec(nombre);
    if (mm) {
      cliente = mm[1];
      desc = mm[2];
    }
  }
  desc = desc.replace(/\s+\d+\/\d+\s*$/, "").trim();
  const t = desc.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  let colores: number | null = null, caras: 1 | 2 = 1;
  const mi = /imp(?:re(?:sion)?)?\.?\s*(?:duratop\s*|sigas\s*ducto\s*)?(\d)\s*c(?:olor(?:es)?)?\s*\/\s*(\d)\s*c/.exec(t);
  if (mi) [colores, caras] = [Number(mi[1]), Number(mi[2]) >= 2 ? 2 : 1];
  else if (/sin\s*imp/.test(t)) colores = 0;
  else {
    const m1 = /imp\w*\.?\s*(\d)\s*c/.exec(t);
    if (m1) colores = Number(m1[1]);
  }

  const confeccion: Titulo["confeccion"] = /sin\s*conf/.test(t) ? "Sin Confeccion"
    : t.includes("camiseta") ? "Camiseta"
    : t.includes("troquel") ? "Troquelado"
    : t.includes("lateral") ? "Lateral"
    : t.includes("fondo") ? "Fondo"
    : /^\s*(bob|bobina|bobinas)\b|lamina/.test(t) ? "Sin Confeccion"
    : "Fondo";

  const mm = /(\d+(?:[.,]\d+)?)\s*x\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+)\s*mic/.exec(t);
  const mb = /de\s*(\d+(?:[.,]\d+)?)\s*\/\s*(\d+)\s*mic/.exec(t);
  const dec = (s: string) => Number(s.replace(",", "."));
  const [ancho, largo, micronaje] = mm ? [dec(mm[1]), dec(mm[2]), Number(mm[3])] : mb ? [dec(mb[1]), null, Number(mb[2])] : [null, null, null];
  const material: Titulo["material"] = t.includes("a/d") ? "A/D" : t.includes("p/p") ? "P/P" : /\brec\b/.test(t) ? "B/D Rec" : "B/D";
  const fuelle = /\(f\s*(\d+)\)/.exec(t)?.[1] ?? /\bf\s*(\d+)\b/.exec(t)?.[1] ?? /fuelle\s*\(?(\d+)/.exec(t)?.[1] ?? null;

  return {
    espera, mes, nro, cliente: cliente.replace(/^[\s-]+|[\s-]+$/g, ""), descripcion: desc,
    colores, caras, confeccion, ancho, largo, micronaje, material, fuelle,
    lamina: t.includes("lamina"),
    abierto1Lado: /ab\s*1?\s*\/\s*(1\s*)?lado|ab\s*1\/l\b/.test(t),
  };
}

export type Notas = { codigo: string; notaVenta: string; entrega: string; encargado: string; trabajo: string };

/** Campos de la plantilla de la descripcion de la tarea ("Cod. Interno: ..."). */
export function leerNotas(notas: string): Notas {
  const campo = (k: string) => new RegExp(`^${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:[ \\t]*(.*)$`, "m").exec(notas ?? "")?.[1]?.trim() ?? "";
  return { codigo: campo("Cod. Interno"), notaVenta: campo("Nota Venta"), entrega: campo("Fecha de Entrega"), encargado: campo("Material Encargado"), trabajo: campo("Trabajo") };
}

// --- PDF (el Excel de la OT de la planta) -------------------------------------

export type Pdf = {
  numero: string | null;
  cliente: string | null;
  maquina: string | null;
  medida: number | null;
  material: string | null;
  cilindro: number | null;
  micronaje: number | null;
  metros: number | null;
  mtsPorBobina: number | null;
  colores: number | null;
  color: string | null;
  bobinaTipo: string | null;
  pctLineal: number | null;
  pctMaster: number | null;
  tratado: string | null;
  postura: string | null;
  /** "Medida: 35 X 25" de la confeccion: el largo (lo que se corta) es el segundo. */
  largoBolsa: number | null;
};

/** Texto del PDF ya en renglones, con un espacio entre palabras. */
export function leerPdf(texto: string): Pdf {
  const t = texto.replace(/[ \t\u00a0]+/g, " ").replace(/\n\s*/g, "\n");
  const g = (re: RegExp) => re.exec(t)?.[1]?.trim() ?? null;
  const n = (re: RegExp) => numeroAr(g(re));
  const confeccion = /Medida: ([\d.,]+) X ([\d.,]+)/.exec(t);
  return {
    numero: g(/(?:^|\n)(\d{2}-\d{3})(?=\n| |$)/),
    cliente: g(/(?:^|\n)([^\n]*\(\d{3}\))\s*OC:/),
    maquina: g(/Extrusión en Maquina: ?([^\n]+)/),
    medida: n(/Medida: ([\d.,]+) Material:/),
    material: g(/Medida: [\d.,]+ Material: (B\/D Rec|B\/D|A\/D|P\/P)/),
    cilindro: n(/Cilindro: ([\d.,]+)/),
    micronaje: n(/Micronaje: ([\d.,]+)/),
    metros: n(/Metros: ([\d.,]+)/),
    mtsPorBobina: n(/Mts x Bob: ([\d.,]+)/),
    colores: n(/Colores: (\d)\b/),
    color: g(/(?:^|\n|\*\* )Color: (.+?) Kg\. Master/),
    bobinaTipo: g(/Bob\.Tipo: (.+?) % Lineal/),
    pctLineal: n(/% Lineal: ([\d.,]+)/),
    pctMaster: n(/% Master: ([\d.,]+)/),
    tratado: g(/Tratado: (\d)/),
    postura: g(/Postura: (Polisol|Apaisado)/),
    largoBolsa: confeccion ? numeroAr(confeccion[2]) : null,
  };
}

// --- Datos de la OT -------------------------------------------------------------

export type TareaLeida = { titulo: Titulo; notas: Notas; pdf: Pdf | null; ubicacion: Ubicacion; creada: string; vence: string | null };

function colorDe(l: TareaLeida): { color: OtDatos["extrusion"]["color"]; detalle?: string } {
  const delPdf = l.pdf?.color && l.pdf.color !== "**" ? l.pdf.color : "";
  const c = delPdf || (/(cristal|natural|blanco|bco|negro|rosa|amarillo|naranja)/i.exec(l.titulo.descripcion)?.[1] ?? "");
  const norm = c.toLowerCase() === "bco" ? "Blanco" : c.charAt(0).toUpperCase() + c.slice(1).toLowerCase();
  if ((COLORES_FILM as readonly string[]).includes(norm)) return { color: norm as OtDatos["extrusion"]["color"] };
  return c ? { color: "Color", detalle: norm } : { color: null };
}

function bobinaTipoDe(l: TareaLeida): OtDatos["extrusion"]["bobinaTipo"] {
  const tipo = (l.pdf?.bobinaTipo ?? "").replace("Lámina", "Lamina");
  const fuelle = /(\d+)/.exec(tipo)?.[1] ?? l.titulo.fuelle;
  const validos = BOBINA_TIPOS as readonly string[];
  if (validos.includes(tipo)) return tipo as OtDatos["extrusion"]["bobinaTipo"];
  if (fuelle && validos.includes(fuelle)) return fuelle as OtDatos["extrusion"]["bobinaTipo"];
  if (l.titulo.lamina) return "Lamina";
  if (l.titulo.abierto1Lado) return "Ab 1/Lado";
  return "Tubo";
}

function confeccionDe(l: TareaLeida): OtDatos["confeccion"]["tipo"] {
  // En el tablero de Confeccion la bolsa se corta aunque el titulo diga lamina (laminas separadoras).
  if (l.titulo.confeccion === "Sin Confeccion" && l.ubicacion.tipo === "sector" && l.ubicacion.sector === "confeccion" && !/sin\s*conf/i.test(l.titulo.descripcion)) return "Fondo Sin Soldar";
  return l.titulo.confeccion;
}

/**
 * Largo de la bolsa: el de la confeccion del PDF; si no, el del titulo (en la
 * lateral, el ancho de la bolsa). El del titulo gana si el PDF lo redondea
 * (12,5 -> 13) o si el PDF trae el cilindro en lugar del largo.
 */
function largoDe(l: TareaLeida, medida: number, tipo: OtDatos["confeccion"]["tipo"], colores: number, cilindro: number | null): number | null {
  if (tipo === "Sin Confeccion") return null;
  const { ancho, largo } = l.titulo;
  // Lateral: el film es el alto de la bolsa; lo que se corta es el otro numero del titulo.
  const delTitulo = tipo === "Lateral" && ancho && largo ? (Math.abs(largo - medida) < 0.01 ? ancho : largo) : largo;
  const delPdf = l.pdf?.largoBolsa ?? null;
  if (delPdf && delTitulo && (Math.abs(delPdf - delTitulo) < 1 || (cilindro && Math.abs(delPdf - cilindro) < 0.01))) return delTitulo;
  if (delPdf) return delPdf;
  return delTitulo ?? (colores > 0 ? null : cilindro);
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Fecha de entrega: la de vencimiento de la tarea; si no, la del texto libre ("10 DIAS", "2 SEMANA DE ENERO"). */
export function entregaDe(l: Pick<TareaLeida, "vence" | "creada" | "notas">): string {
  if (l.vence) return l.vence;
  const base = new Date(`${l.creada.slice(0, 10)}T12:00:00Z`);
  const t = l.notas.entrega.toLowerCase();
  const dias = /(\d+)\s*d[ií]as/.exec(t);
  if (dias) return iso(new Date(base.getTime() + Number(dias[1]) * 86_400_000));
  const semana = /(\d+)\s*semana/.exec(t);
  const mesIdx = MESES.findIndex((m) => t.includes(m));
  if (mesIdx >= 0) {
    const anio = mesIdx + 1 < base.getUTCMonth() + 1 ? base.getUTCFullYear() + 1 : base.getUTCFullYear();
    const dia = /(\d{1,2})\s*de\s*[a-z]/.exec(t)?.[1] ?? (semana ? String(Math.min(28, Number(semana[1]) * 7 - 2)) : "15");
    return `${anio}-${String(mesIdx + 1).padStart(2, "0")}-${dia.padStart(2, "0")}`;
  }
  if (semana) return iso(new Date(base.getTime() + Number(semana[1]) * 7 * 86_400_000));
  return iso(new Date(base.getTime() + 15 * 86_400_000));
}

/** Numero de OT del titulo ("12-074" creada en diciembre de 2026 -> "2026-12-074"); null si no tiene. */
export function numeroDeTarea(titulo: Pick<Titulo, "mes" | "nro">, pdf: Pick<Pdf, "numero"> | null, creada: string): string | null {
  const [mes, nro] = titulo.mes && titulo.nro && titulo.nro !== "000" ? [titulo.mes, titulo.nro] : pdf?.numero ? pdf.numero.split("-") : [null, null];
  if (!mes || !nro || Number(mes) < 1 || Number(mes) > 12) return null;
  const c = new Date(creada);
  // Una "12-0xx" creada en enero es del año anterior.
  const anio = Number(mes) > c.getUTCMonth() + 2 ? c.getUTCFullYear() - 1 : c.getUTCFullYear();
  return `${anio}-${mes}-${nro}`;
}

/** Numero de cliente de iPN: el del PDF ("Ferva S.A. (056)"), si no el prefijo del codigo ("582-MILOFI-01"). */
export function numeroClienteDe(l: Pick<TareaLeida, "pdf" | "notas">): string | null {
  const pdf = /\((\d{3})\)/.exec(l.pdf?.cliente ?? "")?.[1];
  if (pdf && pdf !== "000") return pdf;
  const cod = /^\s*(\d{1,3})\s*-/.exec(l.notas.codigo)?.[1];
  return cod ? cod.padStart(3, "0") : null;
}

export function leerTarea(t: TareaAsana, textoPdf: string | null): TareaLeida {
  return { titulo: leerTitulo(t.nombre), notas: leerNotas(t.notas), pdf: textoPdf ? leerPdf(textoPdf) : null, ubicacion: ubicacionDeTarea(t), creada: t.creada, vence: t.vence };
}

/** Datos de la OT segun la tarea (sin validar: la sincronizacion los pasa por `otDatosSchema`). */
export function datosDeTarea(l: TareaLeida): OtDatos {
  const d = datosVacios();
  const p = l.pdf;
  const { color, detalle } = colorDe(l);
  const maqPdf = p?.maquina?.trim() ?? null;
  const maquina = maqPdf && (MAQUINAS_EXTRUSION as readonly string[]).includes(maqPdf) ? (maqPdf as OtDatos["extrusion"]["maquina"]) : null;
  const colores = p?.colores ?? l.titulo.colores ?? 0;
  const tipo = confeccionDe(l);
  const cilindro = p?.cilindro && p.cilindro > 0 ? p.cilindro : null;
  const medida = p?.medida ?? l.titulo.ancho ?? 0;
  const enSector = l.ubicacion.tipo === "sector" ? l.ubicacion : null;
  d.descripcionMaterial = l.titulo.descripcion.slice(0, 300);
  d.extrusion = {
    ...d.extrusion,
    maquina,
    medida,
    micronaje: p?.micronaje ?? l.titulo.micronaje ?? 0,
    metros: p?.metros ?? 0,
    mtsPorBobina: p?.mtsPorBobina && p.mtsPorBobina > 0 ? p.mtsPorBobina : null,
    color,
    ...(detalle ? { colorDetalle: detalle.slice(0, 40) } : {}),
    bobinaTipo: bobinaTipoDe(l),
    tratado: p?.tratado === "1" || p?.tratado === "2" ? p.tratado : null,
    material: (p?.material ?? l.titulo.material) as OtDatos["extrusion"]["material"],
    pctLineal: p?.pctLineal ?? d.extrusion.pctLineal,
    pctMaster: p?.pctMaster ?? 0,
    ...(maqPdf && !maquina ? { nota: `Extrusión en máquina: ${maqPdf}` } : {}),
  };
  const tercero = enSector?.sector === "impresion" && enSector.tercero;
  d.impresion = {
    ...d.impresion,
    cilindro: colores > 0 ? cilindro : null,
    colores,
    caras: colores > 0 ? l.titulo.caras : 1,
    postura: colores > 0 && (p?.postura === "Polisol" || p?.postura === "Apaisado") ? p.postura : null,
    ...(tercero ? { maquina: "Terceros", nota: `Impresión de terceros (${enSector.seccion})` } : {}),
  };
  d.confeccion = { ...d.confeccion, tipo, largo: largoDe(l, medida, tipo, colores, cilindro) };
  d.embalaje = { ...d.embalaje, tipo: tipo === "Sin Confeccion" ? "Bob" : "Bolsa" };
  if (/urgente/i.test(`${l.notas.entrega} ${l.titulo.descripcion}`) && l.ubicacion.tipo !== "admin") d.prioridad = "Urgente";
  d.observaciones = [
    "Desde Asana.",
    l.notas.entrega ? `Entrega según Asana: ${l.notas.entrega}.` : "",
    l.notas.notaVenta ? `Nota de venta: ${l.notas.notaVenta}.` : "",
    l.notas.encargado ? `Material encargado: ${l.notas.encargado}.` : "",
    l.titulo.espera ? `En Asana: (${l.titulo.espera}).` : "",
    p ? "" : "Sin PDF en Asana: medidas sacadas del título, revisar metros y bobinas.",
  ].filter(Boolean).join(" ").slice(0, 1000);
  return d;
}

/** OC del titulo ("... - OC: 52189 -"). */
export const ocDeTarea = (l: TareaLeida) => /\bOC:?\s*([\w-]+)/i.exec(l.titulo.descripcion)?.[1]?.replace(/-+$/, "") || null;

/** Codigo interno de la plantilla, si es un codigo de verdad. */
export const codigoDeTarea = (l: TareaLeida) => (l.notas.codigo && !/^OT Interna/i.test(l.notas.codigo) ? l.notas.codigo.slice(0, 50) : null);

// --- Cambios -----------------------------------------------------------------

type Plano = Record<string, unknown>;

function aplanar(o: unknown, prefijo = "", out: Plano = {}): Plano {
  if (o && typeof o === "object" && !Array.isArray(o)) {
    for (const [k, v] of Object.entries(o)) aplanar(v, prefijo ? `${prefijo}.${k}` : k, out);
  } else out[prefijo] = o ?? null;
  return out;
}

/** Campos (ruta con puntos) que cambiaron entre dos lecturas de la misma tarea. Las observaciones no cuentan. */
export function camposCambiados(antes: OtDatos, despues: OtDatos): string[] {
  const a = aplanar(antes), b = aplanar(despues);
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => k !== "observaciones" && JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null))
    .sort();
}

/**
 * Aplica sobre los datos actuales de la OT solo lo que cambio en Asana desde la
 * lectura anterior: lo que se corrigio a mano en el sistema y Asana no toco, queda.
 */
export function aplicarCambios(actual: OtDatos, antes: OtDatos, despues: OtDatos): OtDatos {
  const nuevo = structuredClone(actual) as unknown as Plano;
  const b = aplanar(despues);
  for (const ruta of camposCambiados(antes, despues)) {
    const partes = ruta.split(".");
    let nodo = nuevo;
    for (const p of partes.slice(0, -1)) {
      if (!nodo[p] || typeof nodo[p] !== "object") nodo[p] = {};
      nodo = nodo[p] as Plano;
    }
    const ultimo = partes[partes.length - 1];
    if (ruta in b) nodo[ultimo] = b[ruta];
    else delete nodo[ultimo];
  }
  return nuevo as unknown as OtDatos;
}
