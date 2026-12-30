import { z } from "zod";
import { ETIQUETA_SECTOR, ETIQUETA_UNIDAD, UNIDADES_POR_SECTOR, UNIDADES_PRODUCIDO, type Sector, type UnidadProducido } from "./opciones";

/**
 * Tramos de trabajo de una etapa (control de produccion, fase 2): cada vez que
 * la maquina arranca y para queda un tramo con maquina, operario, inicio, fin,
 * lo producido, el scrap y, si se paro, el motivo. Con los tramos sale la
 * produccion de cada dia y en que se fueron las horas de cada maquina.
 * Modulo puro: lo usan las actions y la tablet, y tiene tests.
 */

/** Por que se paro la maquina (lo elige el operario al pausar). */
export const MOTIVOS_PARADA = [
  "descanso",
  "cambio_trabajo",
  "falta_material",
  "falla",
  "mantenimiento",
  "corte_luz",
  "fin_turno",
  "otro",
] as const;
export type MotivoParada = (typeof MOTIVOS_PARADA)[number];

export const ETIQUETA_MOTIVO: Record<MotivoParada, string> = {
  descanso: "Comida o descanso",
  cambio_trabajo: "Cambio de trabajo o limpieza",
  falta_material: "Falta de material",
  falla: "Falla o rotura",
  mantenimiento: "Mantenimiento",
  corte_luz: "Corte de luz",
  fin_turno: "Fin de turno sin relevo",
  otro: "Otro",
};

/** Como termino un tramo: la maquina paro (con motivo), hubo cambio de turno sin parar, o se termino la etapa. */
export const CIERRES_TRAMO = ["parada", "turno", "fin"] as const;
export type CierreTramo = (typeof CIERRES_TRAMO)[number];

/** Acciones de la tablet que cierran un tramo y piden la carga. */
export type TipoCarga = "pausar" | "turno" | "terminar";

/** Lo que carga el operario al cerrar un tramo. */
export type Carga = {
  producido: number;
  unidad: UnidadProducido;
  /** Siempre en kg. */
  scrap: number;
  motivo: MotivoParada | null;
  nota: string;
};

const cargaBase = z.object({
  producido: z.number({ error: "Ingresá cuánto se produjo (0 si nada)." }).min(0, "Lo producido no puede ser negativo."),
  unidad: z.enum(UNIDADES_PRODUCIDO, { error: "Elegí la unidad." }),
  scrap: z.number({ error: "El scrap es un número en kg (0 si no hubo)." }).min(0, "El scrap no puede ser negativo."),
  motivo: z.enum(MOTIVOS_PARADA, { error: "Elegí por qué se para la máquina." }).nullable(),
  nota: z.string().trim().max(500, "Máximo 500 caracteres."),
});

/**
 * Valida la carga de un tramo. Al pausar el motivo es obligatorio (y "Otro"
 * pide la nota); al cambiar de turno o terminar no hay motivo. La unidad tiene
 * que ser del sector y, si la etapa ya se viene cargando en una, esa misma
 * (lo producido se suma). Terminar una etapa pausada no obliga a cargar nada:
 * lo producido ya se cargo al pausar.
 */
/**
 * Al terminar impresion el scrap es obligatorio (0 vale): ahi se carga la perdida
 * total de la etapa, pesando lo que se tiro (decidido el 2026-12-30). En el resto
 * vacio es 0.
 */
export function scrapObligatorio(sector: Sector, tipo: TipoCarga): boolean {
  return sector === "impresion" && tipo === "terminar";
}

export function leerCarga(
  campos: { producido: number | null; unidad: string; scrap: number | null; motivo: string; nota: string },
  ctx: { sector: Sector; tipo: TipoCarga; unidadEtapa: UnidadProducido | null; producidoOpcional?: boolean },
): { ok: true; carga: Carga } | { ok: false; error: string } {
  if (scrapObligatorio(ctx.sector, ctx.tipo) && campos.scrap === null) {
    return { ok: false, error: "Cargá el scrap de impresión: pesá lo que se tiró. Si no hubo, poné 0." };
  }
  const r = cargaBase.safeParse({
    producido: campos.producido ?? (ctx.producidoOpcional ? 0 : undefined),
    unidad: campos.unidad || ctx.unidadEtapa || UNIDADES_POR_SECTOR[ctx.sector][0],
    scrap: campos.scrap ?? 0,
    motivo: ctx.tipo === "pausar" ? campos.motivo || undefined : null,
    nota: campos.nota,
  });
  if (!r.success) return { ok: false, error: r.error.issues[0].message };
  const c = r.data;
  const permitidas = UNIDADES_POR_SECTOR[ctx.sector];
  if (!permitidas.includes(c.unidad)) {
    return { ok: false, error: `En ${ETIQUETA_SECTOR[ctx.sector]} se carga en ${permitidas.map((u) => ETIQUETA_UNIDAD[u]).join(" o ")}.` };
  }
  if (ctx.unidadEtapa && c.unidad !== ctx.unidadEtapa) {
    return { ok: false, error: `Esta etapa se viene cargando en ${ETIQUETA_UNIDAD[ctx.unidadEtapa]}.` };
  }
  if (c.motivo === "otro" && c.nota === "") return { ok: false, error: "Contá por qué se para la máquina." };
  return { ok: true, carga: c };
}

// --- Que tramos abrir y cerrar -------------------------------------------------

export type TramoAbierto = { id: number; inicio: Date; maquinaId: number | null; operarioId: number | null };

export type TramoACerrar = {
  /** Id del tramo abierto; null = no habia (etapa iniciada antes de los tramos): se inserta ya cerrado. */
  id: number | null;
  inicio: Date;
  fin: Date;
  maquinaId: number | null;
  operarioId: number | null;
  producido: number | null;
  unidad: UnidadProducido | null;
  scrap: number | null;
  cierre: CierreTramo;
  motivo: MotivoParada | null;
  nota: string | null;
};

export type TramoAAbrir = { inicio: Date; maquinaId: number | null; operarioId: number | null };

export type PlanTramos = { cerrar?: TramoACerrar; abrir?: TramoAAbrir };

type AccionTramo = "iniciar" | "pausar" | "reanudar" | "turno" | "terminar" | "reabrir";

/**
 * Que tramos hay que cerrar y abrir para una accion de la tablet. No toca la
 * base. Iniciar y reanudar abren uno; pausar lo cierra como parada; el cambio
 * de turno cierra el del que sale y abre el del que entra a la misma hora (la
 * maquina no para); terminar cierra el abierto o, si la etapa estaba pausada y
 * se cargo algo mas, deja un tramo de cero minutos con eso.
 */
export function planTramos(p: {
  accion: AccionTramo;
  ahora: Date;
  abierto: TramoAbierto | null;
  etapa: { estado: string; ultimoInicioEn: Date | null; maquinaId: number | null };
  /** Iniciar y reanudar: la maquina elegida. */
  maquinaId?: number | null;
  /** Iniciar, reanudar: quien trabaja. Turno: quien entra. */
  operarioId?: number | null;
  carga?: Carga;
}): PlanTramos {
  const { accion, ahora, abierto, etapa, carga } = p;
  const datosCarga = {
    producido: carga ? carga.producido : null,
    unidad: carga ? carga.unidad : null,
    scrap: carga ? carga.scrap : null,
    nota: carga && carga.nota !== "" ? carga.nota : null,
  };
  // El tramo que se cierra: el abierto o, si no hay (etapa iniciada antes de los tramos), uno desde el ultimo inicio.
  const aCerrar = (cierre: CierreTramo, motivo: MotivoParada | null): TramoACerrar => ({
    id: abierto?.id ?? null,
    inicio: abierto?.inicio ?? etapa.ultimoInicioEn ?? ahora,
    fin: ahora,
    maquinaId: abierto ? abierto.maquinaId : etapa.maquinaId,
    operarioId: abierto?.operarioId ?? null,
    ...datosCarga,
    cierre,
    motivo,
  });

  switch (accion) {
    case "iniciar":
    case "reanudar":
      return {
        // No deberia haber uno abierto; si quedo alguno, se cierra para no tener dos.
        ...(abierto ? { cerrar: { ...aCerrar("parada", null), producido: null, unidad: null, scrap: null, nota: null } } : {}),
        abrir: { inicio: ahora, maquinaId: p.maquinaId ?? null, operarioId: p.operarioId ?? null },
      };
    case "pausar":
      return { cerrar: aCerrar("parada", carga?.motivo ?? null) };
    case "turno": {
      const cerrar = aCerrar("turno", null);
      return { cerrar, abrir: { inicio: ahora, maquinaId: cerrar.maquinaId, operarioId: p.operarioId ?? null } };
    }
    case "terminar":
      if (etapa.estado === "en_curso") return { cerrar: aCerrar("fin", null) };
      // Pausada: lo producido ya se cargo al pausar; si quedo algo, va en un tramo de cero minutos.
      if (carga && (carga.producido > 0 || carga.scrap > 0)) {
        return {
          cerrar: { ...aCerrar("fin", null), id: null, inicio: ahora, maquinaId: etapa.maquinaId, operarioId: null },
        };
      }
      return {};
    case "reabrir":
      return {};
  }
}

/** Minutos de un tramo (el abierto, hasta ahora). */
export function minutosTramo(t: { inicio: Date; fin: Date | null }, ahora: Date): number {
  return Math.max(0, ((t.fin ?? ahora).getTime() - t.inicio.getTime()) / 60_000);
}

/** "120 kg, scrap 3 kg" para el historial y la tablet. */
export function textoCarga(c: Pick<Carga, "producido" | "unidad" | "scrap">, formato: (n: number) => string): string {
  return `${formato(c.producido)} ${ETIQUETA_UNIDAD[c.unidad]}, scrap ${formato(c.scrap)} kg`;
}

type CargaTramo = { producido: number | null; unidad: UnidadProducido | null; scrap: number | null };

/**
 * Totales de la etapa despues de cambiar la carga de un tramo (editar o
 * borrar): se resta lo que tenia y se suma lo nuevo. Lo producido cuenta solo
 * si esta en la unidad de la etapa; nada baja de 0.
 */
export function totalesConCambio(
  etapa: { producido: number | null; unidadProducido: UnidadProducido | null; merma: number | null },
  antes: CargaTramo,
  despues: CargaTramo,
): { producido: number | null; merma: number | null; unidadProducido: UnidadProducido | null } {
  const unidad = etapa.unidadProducido ?? despues.unidad;
  const redondo = (n: number) => Math.max(0, Math.round(n * 1000) / 1000);
  const cuenta = (c: CargaTramo) => (c.producido !== null && c.unidad !== null && c.unidad === unidad ? c.producido : null);
  const pa = cuenta(antes);
  const pd = cuenta(despues);
  const producido = pa === null && pd === null ? etapa.producido : redondo((etapa.producido ?? 0) - (pa ?? 0) + (pd ?? 0));
  const merma =
    antes.scrap === null && despues.scrap === null ? etapa.merma : redondo((etapa.merma ?? 0) - (antes.scrap ?? 0) + (despues.scrap ?? 0));
  return { producido, merma, unidadProducido: unidad };
}

/** Totales de la etapa despues de borrar la carga de un tramo. */
export function totalesSinCarga(
  etapa: { producido: number | null; unidadProducido: UnidadProducido | null; merma: number | null },
  tramo: CargaTramo,
): { producido: number | null; merma: number | null } {
  const { producido, merma } = totalesConCambio(etapa, tramo, { producido: null, unidad: null, scrap: null });
  return { producido, merma };
}

/** Valida lo que se corrige en una carga: lo producido y el scrap, numeros de 0 en adelante. */
export function leerEdicionCarga(campos: { producido: number | null; scrap: number | null }): { ok: true; producido: number; scrap: number } | { ok: false; error: string } {
  const { producido, scrap } = campos;
  if (producido === null || !Number.isFinite(producido) || producido < 0) return { ok: false, error: "Lo producido es un número de 0 en adelante." };
  if (scrap === null || !Number.isFinite(scrap) || scrap < 0) return { ok: false, error: "El scrap es un número en kg, de 0 en adelante." };
  if (producido > 10_000_000 || scrap > 1_000_000) return { ok: false, error: "Ese número es demasiado grande. Revisalo." };
  return { ok: true, producido, scrap };
}
