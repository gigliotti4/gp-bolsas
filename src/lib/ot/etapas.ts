import { z } from "zod";
import type { OtCalculo } from "./calculo";
import type { OtDatos } from "./input";
import {
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_SECTOR,
  SECTORES,
  UNIDADES_POR_SECTOR,
  UNIDADES_PRODUCIDO,
  type EstadoEtapa,
  type EstadoOt,
  type Sector,
  type UnidadProducido,
} from "./opciones";

/**
 * Etapas de produccion de una OT (una por sector, en orden fijo) y su maquina
 * de estados. Modulo puro: no toca la base, lo usan las actions y las pantallas
 * de la tablet, y tiene tests.
 */

// --- Que etapas lleva una OT -------------------------------------------------

/** Sectores por los que pasa la OT, en orden. Extrusion siempre. */
export function sectoresRequeridos(d: OtDatos): Sector[] {
  const s: Sector[] = ["extrusion"];
  if (d.impresion.colores > 0) s.push("impresion");
  if (d.confeccion.tipo !== "Sin Confeccion") s.push("confeccion");
  return s;
}

/** Posicion fija de cada sector en la secuencia (1..3). */
export function ordenDeSector(sector: Sector): number {
  return SECTORES.indexOf(sector) + 1;
}

/**
 * Filas a crear al pasar la OT a produccion. El orden es la posicion fija del
 * sector (extrusion 1, impresion 2, confeccion 3), aunque falte alguno: asi una
 * etapa que se agrega despues al editar cae en su lugar y no empata con otra.
 */
export function etapasNuevas(d: OtDatos): { sector: Sector; orden: number }[] {
  return sectoresRequeridos(d).map((sector) => ({ sector, orden: ordenDeSector(sector) }));
}

/**
 * Al editar una OT que ya esta en produccion: que etapas pendientes hay que
 * agregar o quitar para que coincidan con los datos nuevos. Una etapa ya
 * iniciada o terminada nunca se toca, solo se avisa.
 */
export function diferenciaEtapas(
  existentes: { sector: Sector; estado: EstadoEtapa }[],
  d: OtDatos,
): { crear: { sector: Sector; orden: number }[]; borrar: Sector[]; avisos: string[] } {
  const requeridos = sectoresRequeridos(d);
  const crear = requeridos
    .filter((s) => !existentes.some((e) => e.sector === s))
    .map((sector) => ({ sector, orden: ordenDeSector(sector) }));
  const sobrantes = existentes.filter((e) => !requeridos.includes(e.sector));
  const borrar = sobrantes.filter((e) => e.estado === "pendiente").map((e) => e.sector);
  const avisos = sobrantes
    .filter((e) => e.estado !== "pendiente")
    .map((e) => `La etapa ${ETIQUETA_SECTOR[e.sector]} ya estaba ${ETIQUETA_ESTADO_ETAPA[e.estado].toLowerCase()} y se conserva.`);
  return { crear, borrar, avisos };
}

// --- Estado de las etapas ----------------------------------------------------

/** Lo minimo que necesita la maquina de estados de una etapa. */
export type EtapaMinima = {
  id: number;
  sector: Sector;
  orden: number;
  estado: EstadoEtapa;
  iniciadaEn: Date | null;
  ultimoInicioEn: Date | null;
  minutosTrabajados: number;
  terminadaEn: Date | null;
};

/** Una etapa se puede trabajar cuando todas las anteriores estan terminadas. */
export function estaHabilitada(etapa: EtapaMinima, todas: EtapaMinima[]): boolean {
  return !todas.some((e) => e.orden < etapa.orden && e.estado !== "terminada");
}

/** Primera etapa sin terminar, o null si la produccion esta completa. */
export function etapaActual(todas: EtapaMinima[]): EtapaMinima | null {
  return [...todas].sort((a, b) => a.orden - b.orden).find((e) => e.estado !== "terminada") ?? null;
}

/** Sector que bloquea a la etapa (la anterior sin terminar), o null. */
export function sectorQueBloquea(etapa: EtapaMinima, todas: EtapaMinima[]): Sector | null {
  const previa = [...todas]
    .filter((e) => e.orden < etapa.orden && e.estado !== "terminada")
    .sort((a, b) => a.orden - b.orden)[0];
  return previa?.sector ?? null;
}

/** Texto corto del avance para listados: "Impresión · en curso". */
export function resumenAvance(todas: EtapaMinima[]): string {
  if (todas.length === 0) return "Sin etapas";
  const actual = etapaActual(todas);
  if (!actual) return "Producción terminada";
  return `${ETIQUETA_SECTOR[actual.sector]} · ${ETIQUETA_ESTADO_ETAPA[actual.estado].toLowerCase()}`;
}

/** Estado que le corresponde a la OT segun sus etapas. */
export function estadoOtDerivado(todas: EtapaMinima[]): "en_produccion" | "terminada" {
  return todas.length > 0 && todas.every((e) => e.estado === "terminada") ? "terminada" : "en_produccion";
}

// --- Acciones sobre una etapa ------------------------------------------------

export const ACCIONES_ETAPA = ["iniciar", "pausar", "reanudar", "terminar", "reabrir"] as const;
export type AccionEtapa = (typeof ACCIONES_ETAPA)[number];
export const ETIQUETA_ACCION: Record<AccionEtapa, string> = {
  iniciar: "Iniciar",
  pausar: "Pausar",
  reanudar: "Reanudar",
  terminar: "Terminar",
  reabrir: "Reabrir",
};

/**
 * Acciones que admite el estado de la OT: en produccion, todas; terminada,
 * solo reabrir una etapa (vuelve a produccion); pendiente o cancelada, ninguna.
 */
export function accionesSegunOt(estadoOt: EstadoOt, acciones: AccionEtapa[]): AccionEtapa[] {
  if (estadoOt === "en_produccion") return acciones;
  if (estadoOt === "terminada") return acciones.filter((a) => a === "reabrir");
  return [];
}

/**
 * Que puede hacer quien mira la etapa. El operario solo trabaja etapas
 * habilitadas; el admin puede forzar el inicio y reabrir una terminada.
 */
export function accionesDisponibles(
  etapa: Pick<EtapaMinima, "estado">,
  ctx: { habilitada: boolean; esAdmin: boolean },
): AccionEtapa[] {
  switch (etapa.estado) {
    case "pendiente":
      return ctx.habilitada || ctx.esAdmin ? ["iniciar"] : [];
    case "en_curso":
      return ["pausar", "terminar"];
    case "pausada":
      return ["reanudar", "terminar"];
    case "terminada":
      return ctx.esAdmin ? ["reabrir"] : [];
  }
}

const cierreBase = z.object({
  producido: z.number({ error: "Ingresá lo producido." }).min(0, "Lo producido no puede ser negativo."),
  unidad: z.enum(UNIDADES_PRODUCIDO),
  merma: z.number({ error: "Ingresá la merma (0 si no hubo)." }).min(0, "La merma no puede ser negativa."),
  observaciones: z.string().trim().max(1000, "Máximo 1000 caracteres."),
});
export type Cierre = z.infer<typeof cierreBase>;

/** Datos de cierre de una etapa, con la unidad restringida a las del sector. */
export function cierreSchemaParaSector(sector: Sector) {
  const permitidas = UNIDADES_POR_SECTOR[sector];
  return cierreBase.refine((c) => permitidas.includes(c.unidad), {
    path: ["unidad"],
    message: `En ${ETIQUETA_SECTOR[sector]} se carga en ${permitidas.join(" o ")}.`,
  });
}

export function minutosEntre(desde: Date, hasta: Date): number {
  return Math.max(0, (hasta.getTime() - desde.getTime()) / 60_000);
}

/** Minutos trabajados incluyendo el tramo abierto si esta en curso. */
export function minutosTotales(etapa: Pick<EtapaMinima, "estado" | "ultimoInicioEn" | "minutosTrabajados">, ahora: Date): number {
  const abierto = etapa.estado === "en_curso" && etapa.ultimoInicioEn ? minutosEntre(etapa.ultimoInicioEn, ahora) : 0;
  return etapa.minutosTrabajados + abierto;
}

/** Horas seguidas en curso a partir de las cuales se avisa: probablemente se olvidaron de pausar. */
export const HORAS_TRAMO_LARGO = 12;

/** True si la etapa lleva mas de HORAS_TRAMO_LARGO en curso sin pausar. */
export function tramoLargo(etapa: Pick<EtapaMinima, "estado" | "ultimoInicioEn">, ahora: Date): boolean {
  return etapa.estado === "en_curso" && etapa.ultimoInicioEn !== null && minutosEntre(etapa.ultimoInicioEn, ahora) > HORAS_TRAMO_LARGO * 60;
}

export type CambiosEtapa = {
  estado: EstadoEtapa;
  iniciadaEn?: Date | null;
  ultimoInicioEn?: Date | null;
  minutosTrabajados?: number;
  terminadaEn?: Date | null;
  producido?: number | null;
  unidadProducido?: UnidadProducido | null;
  merma?: number | null;
  observaciones?: string | null;
};

/**
 * Aplica una accion y devuelve los campos a guardar. No toca la base. Para
 * "terminar" hace falta el cierre (producido, unidad, merma).
 */
export function aplicarAccion(
  etapa: EtapaMinima & { observaciones?: string | null },
  accion: AccionEtapa,
  ahora: Date,
  cierre?: Cierre,
): { ok: true; cambios: CambiosEtapa } | { ok: false; error: string } {
  const e = etapa.estado;
  switch (accion) {
    case "iniciar":
      if (e !== "pendiente") return { ok: false, error: "La tarea ya fue iniciada." };
      return { ok: true, cambios: { estado: "en_curso", iniciadaEn: ahora, ultimoInicioEn: ahora } };
    case "pausar":
      if (e !== "en_curso") return { ok: false, error: "Solo se puede pausar una tarea en curso." };
      return {
        ok: true,
        cambios: { estado: "pausada", minutosTrabajados: minutosTotales(etapa, ahora), ultimoInicioEn: null },
      };
    case "reanudar":
      if (e !== "pausada") return { ok: false, error: "Solo se puede reanudar una tarea pausada." };
      return { ok: true, cambios: { estado: "en_curso", ultimoInicioEn: ahora } };
    case "terminar": {
      if (e !== "en_curso" && e !== "pausada") return { ok: false, error: "Primero hay que iniciar la tarea." };
      if (!cierre) return { ok: false, error: "Faltan los datos de cierre." };
      const obs = anexarObservacion(etapa.observaciones ?? null, cierre.observaciones, ahora);
      return {
        ok: true,
        cambios: {
          estado: "terminada",
          minutosTrabajados: minutosTotales(etapa, ahora),
          ultimoInicioEn: null,
          terminadaEn: ahora,
          producido: cierre.producido,
          unidadProducido: cierre.unidad,
          merma: cierre.merma,
          observaciones: obs,
        },
      };
    }
    case "reabrir":
      if (e !== "terminada") return { ok: false, error: "Solo se puede reabrir una tarea terminada." };
      // Queda pausada: conserva minutos y lo producido, que se corrigen al volver a terminar.
      return { ok: true, cambios: { estado: "pausada", terminadaEn: null, ultimoInicioEn: null } };
  }
}

const partesFecha = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** "07/12 14:32" en la zona horaria de la fabrica. */
export function marcaHora(fecha: Date): string {
  const p = Object.fromEntries(partesFecha.formatToParts(fecha).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}

/** Linea "07/12 14:32 — texto" para las observaciones; null si el texto esta vacio. */
export function lineaObservacion(texto: string, ahora: Date): string | null {
  const t = texto.trim();
  return t === "" ? null : `${marcaHora(ahora)} — ${t}`;
}

/** Agrega una linea "07/12 14:32 — texto" a las observaciones; vacio no agrega nada. */
export function anexarObservacion(actual: string | null, texto: string, ahora: Date): string | null {
  const linea = lineaObservacion(texto, ahora);
  if (linea === null) return actual;
  return actual ? `${actual}\n${linea}` : linea;
}

/** Tiempo estimado por la planilla para el sector. */
export function tiempoEstimadoMin(sector: Sector, c: OtCalculo): number {
  switch (sector) {
    case "extrusion":
      return c.tiempoExtrusionMin;
    case "impresion":
      return c.tiempoImpresionTotalMin;
    case "confeccion":
      return c.tiempoConfeccionMin;
  }
}

// --- Estado de la OT (admin) -------------------------------------------------

/**
 * Botones de estado que ve el admin, en vez de "todos menos el actual". Nunca
 * deja la OT en produccion con todas las etapas terminadas (la tablet no
 * mostraria nada): una OT terminada con etapas se reabre reabriendo una etapa.
 */
export function transicionesOtAdmin(estado: EstadoOt, etapas: { estado: EstadoEtapa }[]): EstadoOt[] {
  const completas = etapas.length > 0 && etapas.every((e) => e.estado === "terminada");
  switch (estado) {
    case "pendiente":
      return ["cancelada"];
    case "en_produccion":
      // Por si quedo trabada con todo terminado (datos viejos): se puede cerrar.
      return completas ? ["terminada", "cancelada"] : ["cancelada"];
    case "terminada":
      // Sin etapas (las importadas) vuelve a pendiente para pasarla a produccion.
      return etapas.length === 0 ? ["pendiente"] : [];
    case "cancelada":
      if (etapas.length === 0) return ["pendiente"];
      return [completas ? "terminada" : "en_produccion"];
  }
}

// --- Tablet ------------------------------------------------------------------

/**
 * Sector que muestra la pantalla de produccion: el asignado al usuario (la tablet
 * de un sector) o, si supervisa y no tiene sector fijo, el que elige por `?sector=`.
 * Null si no se puede determinar.
 */
export function sectorParaProduccion(
  usuario: { sector: Sector | null; supervisa: boolean },
  sectorPedido: string | undefined,
): Sector | null {
  if (usuario.sector) return usuario.sector;
  if (usuario.supervisa && sectorPedido && (SECTORES as readonly string[]).includes(sectorPedido)) {
    return sectorPedido as Sector;
  }
  return null;
}
