import { z } from "zod";

/**
 * Calendario de la planta y objetivos del tablero de control: dias en que no se
 * trabaja (toda la planta o una maquina), meta de extrusion por mes y desde
 * cuando se mide. Se cargan en /maquinas. Modulo puro, con tests.
 */

export const MOTIVOS_CIERRE = ["feriado", "no_laborable", "mantenimiento"] as const;
export type MotivoCierre = (typeof MOTIVOS_CIERRE)[number];
export const ETIQUETA_CIERRE: Record<MotivoCierre, string> = {
  feriado: "Feriado",
  no_laborable: "Día no laborable",
  mantenimiento: "Mantenimiento",
};

/** Dias cerrados, de `desde` a `hasta` inclusive. Sin maquina: toda la planta. */
export type Cierre = { desde: string; hasta: string; maquinaId: number | null; motivo: MotivoCierre; detalle: string | null };

/** Meta de extrusion (kg por mes) que vale desde ese mes ("AAAA-MM") hasta que se carga otra. */
export type MetaMes = { mes: string; kg: number };

/** Meta de extrusion del mes en kg si no se cargo ninguna (definida por el dueño el 2026-12-18). */
export const META_EXTRUSION_KG_MES = 12_000;

export type Plan = { cierres: readonly Cierre[]; metas: readonly MetaMes[]; /** Lo anterior a este dia no se mide. */ medicionDesde: string | null };
export const PLAN_VACIO: Plan = { cierres: [], metas: [], medicionDesde: null };

/** El cierre que alcanza a ese dia: los de toda la planta y, si se pide una maquina, los suyos. */
export function cierreDelDia(cierres: readonly Cierre[], iso: string, maquinaId: number | null = null): Cierre | null {
  return cierres.find((c) => c.desde <= iso && iso <= c.hasta && (c.maquinaId === null || c.maquinaId === maquinaId)) ?? null;
}

/** La meta vigente en el mes de `iso`: la ultima cargada para ese mes o uno anterior. */
export function metaVigente(metas: readonly MetaMes[], iso: string): number {
  const mes = iso.slice(0, 7);
  let vigente: MetaMes | null = null;
  for (const m of metas) if (m.mes <= mes && (!vigente || m.mes > vigente.mes)) vigente = m;
  return vigente?.kg ?? META_EXTRUSION_KG_MES;
}

export function textoCierre(c: Pick<Cierre, "motivo" | "detalle">): string {
  return c.detalle ?? ETIQUETA_CIERRE[c.motivo];
}

const MAX_DIAS_CIERRE = 366;
const fecha = (mensaje: string) =>
  z.string().refine((v) => /^20\d{2}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toJSON()?.slice(0, 10) === v, { message: mensaje });

/** Alta de un cierre. Sin "hasta" es un solo dia; el mantenimiento es siempre de una maquina. */
export const cierreSchema = z
  .object({
    desde: fecha("Elegí la fecha."),
    hasta: z.union([z.literal(""), fecha("La fecha de fin no es válida.")]),
    maquinaId: z.number().int().positive().nullable(),
    motivo: z.enum(MOTIVOS_CIERRE, { message: "Elegí el motivo." }),
    detalle: z.string().trim().max(80, "El detalle es como máximo de 80 letras."),
  })
  .transform((c) => ({ ...c, hasta: c.hasta || c.desde, detalle: c.detalle || null }))
  .superRefine((c, ctx) => {
    if (c.hasta < c.desde) ctx.addIssue({ code: "custom", message: "La fecha de fin es anterior a la de inicio." });
    else if ((Date.parse(c.hasta) - Date.parse(c.desde)) / 86_400_000 >= MAX_DIAS_CIERRE) ctx.addIssue({ code: "custom", message: "Es demasiado largo: como máximo un año." });
    if (c.motivo === "mantenimiento" && c.maquinaId === null) ctx.addIssue({ code: "custom", message: "Elegí la máquina en mantenimiento." });
  });

export const metaSchema = z.object({
  mes: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Elegí desde qué mes vale."),
  kg: z.number({ message: "Escribí la meta en kg." }).positive("La meta tiene que ser mayor a 0.").max(1_000_000, "La meta es demasiado grande."),
});

export const medicionSchema = z.union([z.literal("").transform(() => null), fecha("La fecha no es válida.")]);
