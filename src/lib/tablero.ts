import { cierreDelDia, metaVigente, PLAN_VACIO, type Cierre, type Plan } from "./calendario";
import { DIAS_SEMANA_DEFECTO } from "./maquinas";
import { fechaCorta, fechaIso, ZONA_HORARIA } from "./ot/formato";
import { SECTORES, UNIDADES_PRODUCIDO, type Sector, type UnidadProducido } from "./ot/opciones";
import type { MotivoParada } from "./ot/tramos";

/**
 * Tablero de control de produccion (fase 3): lo que hizo cada maquina en un
 * dia, semana, mes o año, contra la meta de extrusion y las horas disponibles.
 * Sale de los tramos que carga la tablet. Reemplaza la planilla "Detalle
 * Mensual". Modulo puro: lo usa la pagina /control y tiene tests.
 */

export const PERIODOS = ["dia", "semana", "mes", "anio"] as const;
export type Periodo = (typeof PERIODOS)[number];
export const ETIQUETA_PERIODO: Record<Periodo, string> = { dia: "Día", semana: "Semana", mes: "Mes", anio: "Año" };

const MESES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const DIAS_LARGOS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const DIAS_CORTOS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];

// --- Fechas "AAAA-MM-DD" (dias de calendario: la aritmetica va en UTC) ---------

function aUtc(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
const deUtc = (d: Date) => d.toISOString().slice(0, 10);

export function esFechaIso(v: unknown): v is string {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const y = Number(v.slice(0, 4));
  return y >= 2000 && y <= 2100 && deUtc(aUtc(v)) === v;
}

export function sumarDias(iso: string, n: number): string {
  const d = aUtc(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return deUtc(d);
}

/** Primer dia del mes de `iso`, corrido `meses` meses. */
function primeroDelMes(iso: string, meses = 0): string {
  const [y, m] = iso.split("-").map(Number);
  return deUtc(new Date(Date.UTC(y, m - 1 + meses, 1)));
}

/** 1 = lunes … 7 = domingo. */
export function diaSemana(iso: string): number {
  const w = aUtc(iso).getUTCDay();
  return w === 0 ? 7 : w;
}

/** Dias desde `desde` hasta el anterior a `hasta`. */
export function diasEntre(desde: string, hasta: string): string[] {
  const dias: string[] = [];
  for (let d = desde; d < hasta; d = sumarDias(d, 1)) dias.push(d);
  return dias;
}

/** Con 5 dias por semana trabaja de lunes a viernes; con 6, hasta el sabado. */
export function esDiaHabil(iso: string, diasPorSemana: number): boolean {
  return diaSemana(iso) <= diasPorSemana;
}

/** Dia habil que no esta cerrado por feriado, dia no laborable o mantenimiento de esa maquina. */
export function esLaborable(iso: string, diasPorSemana: number, cierres: readonly Cierre[], maquinaId: number | null = null): boolean {
  return esDiaHabil(iso, diasPorSemana) && cierreDelDia(cierres, iso, maquinaId) === null;
}

/**
 * El mismo periodo sin lo anterior al inicio de la medicion (sus partes quedan
 * en el mismo orden, vacias las que ya pasaron): es lo que se suma y se compara.
 */
export function rangoMedido(rango: Rango, medicionDesde: string | null): Rango {
  if (!medicionDesde || medicionDesde <= rango.desde) return rango;
  const recortar = <T extends { desde: string; hasta: string }>(p: T): T => ({ ...p, desde: medicionDesde <= p.desde ? p.desde : medicionDesde < p.hasta ? medicionDesde : p.hasta });
  return { ...recortar(rango), partes: rango.partes.map(recortar) };
}

/** Minutos que la hora de la fabrica le lleva a UTC en ese instante (Argentina: -180). */
function desfaseMin(instante: Date): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: ZONA_HORARIA,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    })
      .formatToParts(instante)
      .map((x) => [x.type, x.value]),
  );
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return Math.round((local - Math.floor(instante.getTime() / 1000) * 1000) / 60_000);
}

/** Instante en que empieza el dia `iso` en la fabrica (00:00 hora argentina). */
export function inicioDelDia(iso: string): Date {
  const utc = aUtc(iso).getTime();
  const d1 = desfaseMin(new Date(utc));
  const t = utc - d1 * 60_000;
  const d2 = desfaseMin(new Date(t));
  return new Date(d2 === d1 ? t : utc - d2 * 60_000);
}

// --- Periodos -----------------------------------------------------------------

/** Un pedazo del periodo para el detalle: un dia (semana, mes) o un mes (año). */
export type Parte = { clave: string; desde: string; hasta: string; etiqueta: string };

export type Rango = {
  periodo: Periodo;
  /** Primer dia y el dia siguiente al ultimo. */
  desde: string;
  hasta: string;
  titulo: string;
  /** Una fecha del periodo anterior y del siguiente, para navegar. */
  anterior: string;
  siguiente: string;
  partes: Parte[];
};

const ddmm = (iso: string) => fechaCorta(iso).slice(0, 5);
const etiquetaDia = (iso: string) => `${DIAS_CORTOS[diaSemana(iso) - 1]} ${ddmm(iso)}`;
const parteDia = (iso: string): Parte => ({ clave: iso, desde: iso, hasta: sumarDias(iso, 1), etiqueta: etiquetaDia(iso) });

/** El dia, la semana (lunes a domingo), el mes o el año que contiene `fecha`. */
export function rangoDe(periodo: Periodo, fecha: string): Rango {
  switch (periodo) {
    case "dia":
      return {
        periodo,
        desde: fecha,
        hasta: sumarDias(fecha, 1),
        titulo: `${DIAS_LARGOS[diaSemana(fecha) - 1]} ${fechaCorta(fecha)}`,
        anterior: sumarDias(fecha, -1),
        siguiente: sumarDias(fecha, 1),
        partes: [parteDia(fecha)],
      };
    case "semana": {
      const lunes = sumarDias(fecha, 1 - diaSemana(fecha));
      const hasta = sumarDias(lunes, 7);
      return {
        periodo,
        desde: lunes,
        hasta,
        titulo: `Semana del ${ddmm(lunes)} al ${fechaCorta(sumarDias(hasta, -1))}`,
        anterior: sumarDias(lunes, -7),
        siguiente: hasta,
        partes: diasEntre(lunes, hasta).map(parteDia),
      };
    }
    case "mes": {
      const desde = primeroDelMes(fecha);
      const hasta = primeroDelMes(fecha, 1);
      return {
        periodo,
        desde,
        hasta,
        titulo: `${MESES[Number(desde.slice(5, 7)) - 1]} ${desde.slice(0, 4)}`,
        anterior: primeroDelMes(fecha, -1),
        siguiente: hasta,
        partes: diasEntre(desde, hasta).map(parteDia),
      };
    }
    case "anio": {
      const y = fecha.slice(0, 4);
      const desde = `${y}-01-01`;
      return {
        periodo,
        desde,
        hasta: `${Number(y) + 1}-01-01`,
        titulo: y,
        anterior: `${Number(y) - 1}-01-01`,
        siguiente: `${Number(y) + 1}-01-01`,
        partes: MESES.map((nombre, i) => {
          const d = primeroDelMes(desde, i);
          return { clave: d.slice(0, 7), desde: d, hasta: primeroDelMes(desde, i + 1), etiqueta: nombre };
        }),
      };
    }
  }
}

// --- Meta de extrusion y horas disponibles ------------------------------------

const habilParaMeta = (iso: string, plan: Plan) => esLaborable(iso, DIAS_SEMANA_DEFECTO, plan.cierres);

/** Meta de extrusion de un dia: la del mes repartida entre sus dias habiles (lunes a viernes, sin los cierres de la planta). */
export function metaDelDia(iso: string, plan: Plan = PLAN_VACIO): number {
  if (!habilParaMeta(iso, plan)) return 0;
  const habiles = diasEntre(primeroDelMes(iso), primeroDelMes(iso, 1)).filter((d) => habilParaMeta(d, plan)).length;
  return metaVigente(plan.metas, iso) / habiles;
}

/** Meta de extrusion entre dos fechas (un mes da la meta del mes; un año, doce). */
export function metaEntre(desde: string, hasta: string, plan: Plan = PLAN_VACIO): number {
  return diasEntre(desde, hasta).reduce((s, d) => s + metaDelDia(d, plan), 0);
}

export type AvanceMeta = {
  meta: number;
  hecho: number;
  /** El periodo incluye hoy. */
  enCurso: boolean;
  /** Lo que tendria que estar hecho al empezar hoy (solo en curso). */
  metaALaFecha: number | null;
  /** Dias habiles que quedan contando hoy (solo en curso). */
  diasRestantes: number;
  /** Kg por dia habil que faltan para llegar (solo en curso y si falta). */
  porDiaNecesario: number | null;
};

export function avanceMeta(rango: Pick<Rango, "desde" | "hasta">, hecho: number, ahora: Date, plan: Plan = PLAN_VACIO): AvanceMeta {
  const hoy = fechaIso(ahora);
  const meta = metaEntre(rango.desde, rango.hasta, plan);
  const enCurso = rango.desde <= hoy && hoy < rango.hasta;
  if (!enCurso) return { meta, hecho, enCurso, metaALaFecha: null, diasRestantes: 0, porDiaNecesario: null };
  const diasRestantes = diasEntre(hoy, rango.hasta).filter((d) => habilParaMeta(d, plan)).length;
  const falta = meta - hecho;
  return {
    meta,
    hecho,
    enCurso,
    metaALaFecha: metaEntre(rango.desde, hoy, plan),
    diasRestantes,
    porDiaNecesario: falta > 0 && diasRestantes > 0 ? falta / diasRestantes : null,
  };
}

/**
 * Horas que la maquina tenia para trabajar en el periodo, hasta ahora: sus
 * horas por dia en cada dia habil ya pasado y, hoy, las transcurridas (como
 * mucho las del dia). No cuentan los dias cerrados de la planta ni los de la maquina.
 */
export function horasDisponibles(
  m: { id: number; horasPorDia: number; diasPorSemana: number },
  rango: Pick<Rango, "desde" | "hasta">,
  ahora: Date,
  cierres: readonly Cierre[] = [],
): number {
  const hoy = fechaIso(ahora);
  let horas = 0;
  for (const d of diasEntre(rango.desde, rango.hasta)) {
    if (d > hoy) break;
    if (!esLaborable(d, m.diasPorSemana, cierres, m.id)) continue;
    if (d === hoy) horas += Math.min(m.horasPorDia, Math.max(0, (ahora.getTime() - inicioDelDia(d).getTime()) / 3_600_000));
    else horas += m.horasPorDia;
  }
  return horas;
}

// --- Tramos y paradas ---------------------------------------------------------

export type TramoTablero = {
  sector: Sector;
  maquinaId: number | null;
  operarioId: number | null;
  inicio: Date;
  fin: Date | null;
  producido: number | null;
  unidad: UnidadProducido | null;
  scrap: number | null;
};

/**
 * Una parada de la maquina: desde que se pauso con motivo hasta que se volvio
 * a arrancar. Trae el horario de la maquina (null: sin maquina) para no contar
 * como parada lo que la maquina no tenia que trabajar.
 */
export type ParadaTablero = {
  sector: Sector;
  maquinaId: number | null;
  motivo: MotivoParada;
  desde: Date;
  hasta: Date;
  horasPorDia: number | null;
  diasPorSemana: number | null;
};

/**
 * Minutos de una parada que caen en [a, b) y en dias habiles de la maquina
 * (ni el fin de semana de una maquina de 5 dias ni un feriado son tiempo perdido). En las
 * maquinas de un turno, el fin de turno no suma horas: es el final del dia.
 */
export function minutosDeParada(p: ParadaTablero, a: Date, b: Date, ahora: Date, cierres: readonly Cierre[] = []): number {
  if (p.motivo === "fin_turno" && p.horasPorDia !== null && p.horasPorDia < 24) return 0;
  const desde = Math.max(p.desde.getTime(), a.getTime());
  const hasta = Math.min(p.hasta.getTime(), ahora.getTime(), b.getTime());
  if (hasta <= desde) return 0;
  let ms = 0;
  for (let d = fechaIso(new Date(desde)); inicioDelDia(d).getTime() < hasta; d = sumarDias(d, 1)) {
    if (!esLaborable(d, p.diasPorSemana ?? 7, cierres, p.maquinaId)) continue;
    ms += Math.max(0, Math.min(hasta, inicioDelDia(sumarDias(d, 1)).getTime()) - Math.max(desde, inicioDelDia(d).getTime()));
  }
  return ms / 60_000;
}

/**
 * Hasta cuando duro una parada: hasta el siguiente arranque de la etapa; si no
 * hubo, sigue parada mientras la etapa este pausada con la OT en produccion, o
 * termino cuando se termino la etapa.
 */
export function finDeParada(
  p: { fin: Date; siguienteInicio: Date | null; estadoEtapa: string; terminadaEn: Date | null; estadoOt: string },
  ahora: Date,
): Date {
  if (p.siguienteInicio) return p.siguienteInicio;
  if (p.estadoEtapa === "pausada" && p.estadoOt === "en_produccion") return ahora > p.fin ? ahora : p.fin;
  if (p.estadoEtapa === "terminada" && p.terminadaEn && p.terminadaEn > p.fin) return p.terminadaEn;
  return p.fin;
}

/**
 * Cuanto de un tramo cae en la ventana [a, b): los minutos y la fraccion de lo
 * producido (se reparte en proporcion al tiempo). Un tramo abierto llega hasta
 * ahora; uno sin duracion (carga al terminar una etapa pausada) cae entero en
 * la ventana que contiene su inicio.
 */
export function parteDeTramo(t: { inicio: Date; fin: Date | null }, a: Date, b: Date, ahora: Date): { minutos: number; fraccion: number } {
  const ini = t.inicio.getTime();
  const fin = (t.fin ?? ahora).getTime();
  if (fin <= ini) {
    const dentro = ini >= a.getTime() && ini < b.getTime();
    return { minutos: 0, fraccion: dentro ? 1 : 0 };
  }
  const solape = Math.max(0, Math.min(fin, b.getTime()) - Math.max(ini, a.getTime()));
  return { minutos: solape / 60_000, fraccion: solape / (fin - ini) };
}

export type Cantidades = {
  minutos: number;
  producido: Record<UnidadProducido, number>;
  scrap: number;
  /** Tramos con lo producido cargado. Sin ninguno no hay dato: no es lo mismo que haber hecho 0. */
  cargas: number;
};
export type ParadasSector = Record<Sector, { cantidad: number; minutos: number }>;

const cantidadesVacias = (): Cantidades => ({ minutos: 0, producido: { kg: 0, m: 0, unidades: 0 }, scrap: 0, cargas: 0 });

/** Clave de una maquina o una persona dentro de su sector (null: sin maquina o sin dato). */
export const claveDe = (sector: Sector, id: number | null) => `${sector}:${id ?? "-"}`;

export type ResumenTablero = {
  porSector: Record<Sector, Cantidades>;
  porMaquina: Map<string, Cantidades>;
  porPersona: Map<string, Cantidades>;
  /** Parte del periodo -> maquina -> cantidades (la tabla del detalle). */
  porParte: Map<string, Map<string, Cantidades>>;
  /** Kg extruidos en maquinas propias (lo que cuenta para la meta), en total y por parte. */
  extrusionPlanta: number;
  /** Cuantas cargas suman esos kg (0: sin datos). */
  extrusionCargas: number;
  extrusionPorParte: Map<string, number>;
  paradasPorMotivo: Map<MotivoParada, ParadasSector>;
  paradasPorMaquina: Map<string, number>;
};

function sumar(c: Cantidades, t: TramoTablero, p: { minutos: number; fraccion: number }) {
  c.minutos += p.minutos;
  if (t.producido !== null && t.unidad) {
    c.producido[t.unidad] += t.producido * p.fraccion;
    c.cargas += 1;
  }
  c.scrap += (t.scrap ?? 0) * p.fraccion;
}

function obtener<K, V>(m: Map<K, V>, k: K, nuevo: () => V): V {
  let v = m.get(k);
  if (v === undefined) {
    v = nuevo();
    m.set(k, v);
  }
  return v;
}

const cuentaParaMeta = (t: TramoTablero) => t.sector === "extrusion" && t.maquinaId !== null && t.unidad === "kg" && t.producido !== null;

/** Junta los tramos y las paradas del periodo por sector, maquina, persona, parte y motivo. */
export function resumirTablero(
  tramos: readonly TramoTablero[],
  paradas: readonly ParadaTablero[],
  rango: Pick<Rango, "desde" | "hasta" | "partes">,
  ahora: Date,
  cierres: readonly Cierre[] = [],
): ResumenTablero {
  const a = inicioDelDia(rango.desde);
  const b = inicioDelDia(rango.hasta);
  const ventanas = rango.partes.map((p) => ({ clave: p.clave, a: inicioDelDia(p.desde), b: inicioDelDia(p.hasta) }));
  const r: ResumenTablero = {
    porSector: Object.fromEntries(SECTORES.map((s) => [s, cantidadesVacias()])) as Record<Sector, Cantidades>,
    porMaquina: new Map(),
    porPersona: new Map(),
    porParte: new Map(),
    extrusionPlanta: 0,
    extrusionCargas: 0,
    extrusionPorParte: new Map(),
    paradasPorMotivo: new Map(),
    paradasPorMaquina: new Map(),
  };

  for (const t of tramos) {
    const total = parteDeTramo(t, a, b, ahora);
    if (total.minutos === 0 && total.fraccion === 0) continue;
    const maquina = claveDe(t.sector, t.maquinaId);
    sumar(r.porSector[t.sector], t, total);
    sumar(obtener(r.porMaquina, maquina, cantidadesVacias), t, total);
    sumar(obtener(r.porPersona, claveDe(t.sector, t.operarioId), cantidadesVacias), t, total);
    if (cuentaParaMeta(t)) {
      r.extrusionPlanta += t.producido! * total.fraccion;
      r.extrusionCargas += 1;
    }
    for (const v of ventanas) {
      const p = parteDeTramo(t, v.a, v.b, ahora);
      if (p.minutos === 0 && p.fraccion === 0) continue;
      sumar(obtener(obtener(r.porParte, v.clave, () => new Map()), maquina, cantidadesVacias), t, p);
      if (cuentaParaMeta(t)) r.extrusionPorParte.set(v.clave, (r.extrusionPorParte.get(v.clave) ?? 0) + t.producido! * p.fraccion);
    }
  }

  for (const p of paradas) {
    const empieza = p.desde >= a && p.desde < b;
    const minutos = minutosDeParada(p, a, b, ahora, cierres);
    if (!empieza && minutos === 0) continue;
    const porSector = obtener(
      r.paradasPorMotivo,
      p.motivo,
      () => Object.fromEntries(SECTORES.map((s) => [s, { cantidad: 0, minutos: 0 }])) as ParadasSector,
    );
    porSector[p.sector].minutos += minutos;
    if (empieza) {
      porSector[p.sector].cantidad += 1;
      const k = claveDe(p.sector, p.maquinaId);
      r.paradasPorMaquina.set(k, (r.paradasPorMaquina.get(k) ?? 0) + 1);
    }
  }
  return r;
}

/** Lo producido por hora trabajada en esa unidad; null sin horas. */
export function porHora(c: Cantidades, unidad: UnidadProducido): number | null {
  return c.minutos > 0 ? c.producido[unidad] / (c.minutos / 60) : null;
}

/** Unidades en que se cargo algo, la principal del sector primero. */
export function unidadesConDatos(c: Cantidades, principal: UnidadProducido): UnidadProducido[] {
  return [principal, ...UNIDADES_PRODUCIDO.filter((u) => u !== principal && c.producido[u] > 0)];
}
