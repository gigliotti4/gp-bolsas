import type { OtCalculo } from "./ot/calculo";
import type { OtDatos } from "./ot/input";
import type { EstadoEtapa, Sector, UnidadProducido } from "./ot/opciones";
import { sumarDias } from "./tablero";

/**
 * Pantallas de TV de la planta (logica pura): el codigo con que entra cada tele
 * y como se reparte la cola de un sector entre sus maquinas.
 */

/** Sin 0/O, 1/I/L ni U: se dicta y se tipea con el control remoto sin confundir letras. */
export const ALFABETO_CODIGO = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const LARGO_CODIGO = 10;

/** Codigo nuevo al azar (unos 49 bits): sin sesgo, se descartan los bytes que no entran parejo. */
export function generarCodigo(aleatorio: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const base = ALFABETO_CODIGO.length;
  const tope = Math.floor(256 / base) * base;
  let codigo = "";
  while (codigo.length < LARGO_CODIGO) {
    for (const b of aleatorio(LARGO_CODIGO * 2)) {
      if (b >= tope) continue;
      codigo += ALFABETO_CODIGO[b % base];
      if (codigo.length === LARGO_CODIGO) break;
    }
  }
  return codigo;
}

/** Lo que tipeo alguien ("abcde-fghjk", con espacios o guiones) al codigo guardado; null si no puede ser uno. */
export function normalizarCodigo(texto: string): string | null {
  const c = texto.toUpperCase().replace(/[\s-]/g, "");
  if (c.length !== LARGO_CODIGO) return null;
  for (const ch of c) if (!ALFABETO_CODIGO.includes(ch)) return null;
  return c;
}

/** "ABCDEFGHJK" -> "ABCDE-FGHJK", para leerlo y dictarlo. */
export function formatearCodigo(codigo: string): string {
  return `${codigo.slice(0, 5)}-${codigo.slice(5)}`;
}

/** Lo que tiene que sacar el sector, en su unidad: kg a extruir, metros a imprimir, bolsas a confeccionar. */
export function objetivoSector(d: OtDatos, c: OtCalculo, sector: Sector): { cantidad: number; unidad: UnidadProducido } | null {
  switch (sector) {
    case "extrusion":
      return c.kgTotal > 0 ? { cantidad: c.kgTotal, unidad: "kg" } : null;
    case "impresion":
      return d.extrusion.metros > 0 ? { cantidad: d.extrusion.metros, unidad: "m" } : null;
    case "confeccion":
      if (c.bolsasAprox > 0) return { cantidad: c.bolsasAprox, unidad: "unidades" };
      return c.kgTotal > 0 ? { cantidad: c.kgTotal, unidad: "kg" } : null;
  }
}

export type Avance = {
  hecho: number;
  unidad: UnidadProducido;
  /** Lo que hay que sacar, si se carga en la misma unidad. */
  objetivo: number | null;
  /** hecho / objetivo, sin tope (puede pasar de 1). Null sin objetivo comparable. */
  fraccion: number | null;
};

/**
 * Cuanto va de la etapa: lo cargado en los tramos contra lo que pide la OT. Si se
 * cargo en otra unidad (p. ej. impresion en kg) se muestra lo hecho sin porcentaje.
 */
export function avanceEtapa(
  producido: number | null,
  unidad: UnidadProducido | null,
  objetivo: { cantidad: number; unidad: UnidadProducido } | null,
): Avance | null {
  const hecho = producido ?? 0;
  const u = unidad ?? objetivo?.unidad ?? null;
  if (!u) return null;
  if (!objetivo || objetivo.unidad !== u) return hecho > 0 ? { hecho, unidad: u, objetivo: null, fraccion: null } : null;
  return { hecho, unidad: u, objetivo: objetivo.cantidad, fraccion: hecho / objetivo.cantidad };
}

export type Urgencia = "vencida" | "hoy" | "pronto" | "normal";

/** Que tan encima esta la entrega: pasada, hoy, en los proximos dos dias o mas adelante. */
export function urgenciaEntrega(fechaEntrega: string, hoy: string): Urgencia {
  if (fechaEntrega < hoy) return "vencida";
  if (fechaEntrega === hoy) return "hoy";
  if (fechaEntrega <= sumarDias(hoy, 2)) return "pronto";
  return "normal";
}

export type MaquinaPantalla = { id: number; nombre: string; activa: boolean };
type TareaMinima = { etapa: { estado: EstadoEtapa; maquinaId: number | null }; habilitada: boolean };

export type Reparto<T> = {
  /** Una por maquina activa (o inactiva con trabajo), en el orden recibido; primero lo que esta en curso. */
  porMaquina: { maquina: MaquinaPantalla; tareas: T[] }[];
  /** En curso o pausadas sin maquina del sector: fuera de planta o sin dato. */
  sinMaquina: T[];
  /** Pendientes que ya se pueden empezar, en el orden de la cola (entrega mas cercana primero). */
  paraHacer: T[];
  /** Pendientes que esperan a otro sector. */
  despues: T[];
};

const activa = (e: EstadoEtapa) => e === "en_curso" || e === "pausada";

/** Reparte la cola de un sector entre lo que hace cada maquina, lo que sigue y lo que viene despues. */
export function repartirPantalla<T extends TareaMinima>(tareas: readonly T[], maquinas: readonly MaquinaPantalla[]): Reparto<T> {
  const enMaquina = tareas.filter((t) => activa(t.etapa.estado));
  const primeroEnCurso = (a: T, b: T) => Number(b.etapa.estado === "en_curso") - Number(a.etapa.estado === "en_curso");
  const porMaquina = maquinas
    .map((m) => ({ maquina: m, tareas: enMaquina.filter((t) => t.etapa.maquinaId === m.id).sort(primeroEnCurso) }))
    .filter((x) => x.maquina.activa || x.tareas.length > 0);
  const ids = new Set(porMaquina.map((x) => x.maquina.id));
  return {
    porMaquina,
    sinMaquina: enMaquina.filter((t) => t.etapa.maquinaId === null || !ids.has(t.etapa.maquinaId)).sort(primeroEnCurso),
    paraHacer: tareas.filter((t) => t.etapa.estado === "pendiente" && t.habilitada),
    despues: tareas.filter((t) => t.etapa.estado === "pendiente" && !t.habilitada),
  };
}

/** Estado de la maquina segun lo que tiene: trabajando, parada (solo pausadas) o libre. */
export function estadoMaquina(tareas: readonly { etapa: { estado: EstadoEtapa } }[]): "trabajando" | "parada" | "libre" {
  if (tareas.some((t) => t.etapa.estado === "en_curso")) return "trabajando";
  return tareas.length > 0 ? "parada" : "libre";
}

/** La etapa anterior que todavia falta (la primera de la secuencia sin terminar), o null. */
export function etapaQueFalta<E extends { orden: number; estado: EstadoEtapa }>(etapas: readonly E[], orden: number): E | null {
  return [...etapas].sort((a, b) => a.orden - b.orden).find((e) => e.orden < orden && e.estado !== "terminada") ?? null;
}

/** La OT esta marcada como urgente: va primera en la cola de cada sector. */
export function esUrgente(d: { prioridad?: string | null }): boolean {
  return d.prioridad === "Urgente";
}

/**
 * Lo que tiene asignado una maquina y todavia no arranco, en el orden de la
 * cola (urgentes y entrega mas cercana primero): las que ya se pueden empezar
 * y despues las que esperan al sector anterior. Muestra hasta `max`.
 */
export function colaDeMaquina<T extends { etapa: { id: number } }>(
  paraHacer: readonly T[],
  despues: readonly T[],
  maquinaDe: ReadonlyMap<number, string>,
  maquina: string,
  max: number,
): { tareas: T[]; resto: number } {
  const todas = [...paraHacer, ...despues].filter((t) => maquinaDe.get(t.etapa.id) === maquina);
  return { tareas: todas.slice(0, max), resto: Math.max(0, todas.length - max) };
}

/** Con menos tiempo trabajado que esto, el ritmo real todavia no dice nada: se usa el estimado de la OT. */
export const MINUTOS_PARA_RITMO_REAL = 30;

/**
 * Lo hecho y el tiempo trabajado que se comparan para el ritmo. En una OT por
 * bobinas lo del tramo abierto ya se conoce (sus bobinas), asi que se suma junto
 * con su tiempo; si no, solo lo cerrado, para no dividir lo cargado por un tiempo
 * que todavia no cargo nada.
 */
export function medidaParaRitmo(
  etapa: { producido: number | null; minutosTrabajados: number; estado: EstadoEtapa; ultimoInicioEn: Date | null },
  enTramoAbierto: number | null,
  ahora: Date,
): { producido: number | null; minutos: number } {
  if (enTramoAbierto === null || etapa.estado !== "en_curso" || !etapa.ultimoInicioEn) {
    return { producido: etapa.producido, minutos: etapa.minutosTrabajados };
  }
  const corriendo = Math.max(0, (ahora.getTime() - etapa.ultimoInicioEn.getTime()) / 60000);
  return { producido: (etapa.producido ?? 0) + enTramoAbierto, minutos: etapa.minutosTrabajados + corriendo };
}

export type Restante = {
  minutos: number;
  /** Por hora trabajada, en la unidad del avance. */
  ritmo: number;
  unidad: UnidadProducido;
  /** true: el ritmo real de esta etapa; false: el estimado de la OT (p. ej. 35 kg/h). */
  real: boolean;
};

/**
 * Cuanto le falta a la etapa: lo pendiente dividido por el ritmo, si se
 * mantiene sin paradas. El ritmo es el real (lo hecho por hora trabajada, sin
 * paradas) desde la media hora; antes, el estimado de la OT. Null si ya llego o
 * no hay con que medirlo.
 */
export function tiempoRestante(avance: Avance | null, minutosTrabajados: number, estimadoMin: number): Restante | null {
  if (!avance || avance.objetivo === null) return null;
  const falta = avance.objetivo - avance.hecho;
  if (falta <= 0) return null;
  if (minutosTrabajados >= MINUTOS_PARA_RITMO_REAL && avance.hecho > 0) {
    const ritmo = avance.hecho / (minutosTrabajados / 60);
    return { minutos: (falta / ritmo) * 60, ritmo, unidad: avance.unidad, real: true };
  }
  if (estimadoMin > 0) {
    const ritmo = avance.objetivo / (estimadoMin / 60);
    return { minutos: (falta / ritmo) * 60, ritmo, unidad: avance.unidad, real: false };
  }
  return null;
}
