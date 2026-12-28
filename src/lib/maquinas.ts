import { z } from "zod";
import { SECTORES, type Sector } from "./ot/opciones";

/**
 * Maquinas de la planta y personal (control de produccion, fase 1). Modulo
 * puro: lo comparten las actions, la tablet y la pantalla /maquinas, y tiene
 * tests. Reemplaza las columnas por maquina del Excel "Detalle Mensual".
 */

/** Horas por dia que trabaja cada sector si no se indica otra cosa: extrusoras 24 h, el resto un turno. */
export const HORAS_DIA_POR_SECTOR: Record<Sector, number> = { extrusion: 24, impresion: 9, confeccion: 9 };
export const DIAS_SEMANA_DEFECTO = 5;

/** Valor del selector de la tablet para una extrusion que hace un tercero (no se usa una maquina propia). */
export const FUERA_DE_PLANTA = "tercero";

export type MaquinaMinima = {
  id: number;
  sector: Sector;
  nombre: string;
  /** En extrusion, el numero con que la OT nombra la maquina ("1", "2", "3"). */
  codigo: string | null;
  activa: boolean;
  principal: boolean;
  orden: number;
};

/** Horas disponibles por semana: la base para medir cuanto trabajo cada maquina. */
export function horasSemana(m: { horasPorDia: number; diasPorSemana: number }): number {
  return m.horasPorDia * m.diasPorSemana;
}

/** Maquinas activas de un sector, en el orden de la planta. */
export function maquinasDelSector<M extends MaquinaMinima>(maquinas: readonly M[], sector: Sector): M[] {
  return maquinas
    .filter((m) => m.sector === sector && m.activa)
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre));
}

/**
 * Numero de extrusora propia que figura en la OT: "1", "1 + MicroPerf" -> "1";
 * "3" -> "3". Null si la OT no dice maquina o es un tercero (Unifilm, Terceros...).
 */
export function codigoExtrusoraDeOt(maquinaOt: string | null | undefined): string | null {
  const m = /^\s*(\d+)/.exec(maquinaOt ?? "");
  return m ? m[1] : null;
}

/** La OT dice que la extrusion la hace un tercero (no una maquina propia). */
export function extrusionDeTercero(maquinaOt: string | null | undefined): boolean {
  return Boolean(maquinaOt && maquinaOt.trim() !== "" && codigoExtrusoraDeOt(maquinaOt) === null);
}

/**
 * Maquina que la tablet propone al iniciar: en extrusion, la que pide la OT;
 * en cualquier sector, la unica activa si hay una sola. Null = que elija.
 */
export function maquinaSugerida(maquinas: readonly MaquinaMinima[], sector: Sector, maquinaOt: string | null | undefined): number | null {
  const activas = maquinasDelSector(maquinas, sector);
  if (sector === "extrusion") {
    const codigo = codigoExtrusoraDeOt(maquinaOt);
    const pedida = codigo ? activas.find((m) => m.codigo === codigo) : undefined;
    if (pedida) return pedida.id;
  }
  return activas.length === 1 ? activas[0].id : null;
}

/**
 * Maquina que se asigna sola a la extrusion al pasar la OT a produccion: la
 * extrusora propia que pide la OT ("1", "2 + Extruder Banda"), si esta activa.
 * Sin numero (un tercero o sin definir) queda sin asignar.
 */
export function maquinaAlPasarAProduccion(maquinas: readonly MaquinaMinima[], maquinaOt: string | null | undefined): number | null {
  const codigo = codigoExtrusoraDeOt(maquinaOt);
  if (!codigo) return null;
  return maquinasDelSector(maquinas, "extrusion").find((m) => m.codigo === codigo)?.id ?? null;
}

/**
 * Valida la maquina que se le asigna a una etapa pendiente, antes de iniciarla,
 * para ordenar la cola por maquina. Vacio = sin asignar.
 */
export function elegirMaquinaAsignada(
  valor: string | null | undefined,
  maquinas: readonly MaquinaMinima[],
  sector: Sector,
): { ok: true; maquinaId: number | null } | { ok: false; error: string } {
  const v = (valor ?? "").trim();
  if (v === "") return { ok: true, maquinaId: null };
  const m = maquinasDelSector(maquinas, sector).find((x) => x.id === Number(v));
  if (!m) return { ok: false, error: "Esa máquina no es de este sector o está desactivada." };
  return { ok: true, maquinaId: m.id };
}

/**
 * Valida la maquina que manda la tablet al iniciar una etapa. Si el sector
 * tiene maquinas activas hay que elegir una; en extrusion ademas se acepta
 * "fuera de planta" (lo hace un tercero) y queda sin maquina.
 */
export function elegirMaquinaInicio(
  valor: string | null | undefined,
  maquinas: readonly MaquinaMinima[],
  sector: Sector,
): { ok: true; maquinaId: number | null } | { ok: false; error: string } {
  const v = (valor ?? "").trim();
  const activas = maquinasDelSector(maquinas, sector);
  if (v === FUERA_DE_PLANTA) {
    if (sector !== "extrusion") return { ok: false, error: "Elegí la máquina en la que se trabaja." };
    return { ok: true, maquinaId: null };
  }
  if (v === "") {
    if (activas.length === 0) return { ok: true, maquinaId: null };
    return { ok: false, error: "Elegí la máquina en la que se trabaja." };
  }
  const id = Number(v);
  const m = activas.find((x) => x.id === id);
  if (!m) return { ok: false, error: "Esa máquina no es de este sector o está desactivada." };
  return { ok: true, maquinaId: m.id };
}

/**
 * Personal de planta: los usuarios con sector (cada operario tiene su usuario,
 * con el sector de su tablet). Los de oficina no tienen sector.
 */
export type OperarioMinimo = { id: number; nombre: string; sector: Sector | null; activo: boolean };

/** Personal activo del sector, por nombre. */
export function operariosDelSector<O extends OperarioMinimo>(operarios: readonly O[], sector: Sector): O[] {
  return operarios
    .filter((o) => o.activo && o.sector === sector)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

/**
 * Quien trabaja en la maquina (al iniciar, reanudar o en el cambio de turno).
 * Si el sector tiene personal cargado hay que elegir; si no, queda sin dato.
 */
export function elegirOperario(
  valor: string | null | undefined,
  operarios: readonly OperarioMinimo[],
  sector: Sector,
): { ok: true; operarioId: number | null } | { ok: false; error: string } {
  const v = (valor ?? "").trim();
  const delSector = operariosDelSector(operarios, sector);
  if (v === "") {
    if (delSector.length === 0) return { ok: true, operarioId: null };
    return { ok: false, error: "Elegí quién trabaja en la máquina." };
  }
  const o = delSector.find((x) => x.id === Number(v));
  if (!o) return { ok: false, error: "Esa persona no es de este sector o no está trabajando." };
  return { ok: true, operarioId: o.id };
}

// --- Formularios de /maquinas --------------------------------------------------

const nombre = (max: number) =>
  z.string().trim().min(2, "Ingresá el nombre.").max(max, `Máximo ${max} caracteres.`);

export const maquinaSchema = z.object({
  nombre: nombre(60),
  sector: z.enum(SECTORES, { error: "Elegí el sector." }),
  /** Solo extrusion: numero con que la OT nombra la maquina. */
  codigo: z
    .string()
    .trim()
    .regex(/^\d{1,2}$/, "El número en la OT es un número (1, 2, 3…).")
    .nullable(),
  horasPorDia: z
    .number({ error: "Ingresá las horas por día." })
    .gt(0, "Las horas por día tienen que ser más de 0.")
    .max(24, "Un día tiene 24 horas como máximo."),
  diasPorSemana: z
    .number({ error: "Ingresá los días por semana." })
    .int("Los días por semana van sin decimales.")
    .min(1, "Al menos 1 día por semana.")
    .max(7, "Una semana tiene 7 días."),
  principal: z.boolean(),
  activa: z.boolean(),
});
export type MaquinaForm = z.infer<typeof maquinaSchema>;

/** Lee el formulario de una maquina (numeros a la argentina; casillas "on"). */
export function maquinaDesdeCampos(campos: {
  nombre: string;
  sector: string;
  codigo: string;
  horasPorDia: number | null;
  diasPorSemana: number | null;
  principal: boolean;
  activa: boolean;
}) {
  const codigo = campos.codigo.trim();
  return maquinaSchema.safeParse({
    ...campos,
    // El numero en la OT solo tiene sentido en extrusion.
    codigo: campos.sector === "extrusion" && codigo !== "" ? codigo : null,
    horasPorDia: campos.horasPorDia ?? undefined,
    diasPorSemana: campos.diasPorSemana ?? undefined,
  });
}

/** Grupo de la cola sin maquina asignada: va al final. */
export const SIN_MAQUINA = "Sin máquina asignada";

/**
 * Separa la cola por maquina asignada (en el orden de la lista, que es por
 * entrega), con los grupos por nombre de maquina y "sin asignar" al final.
 */
export function agruparPorMaquina<T extends { maquina: string | null }>(tareas: readonly T[]): { maquina: string; tareas: T[] }[] {
  const grupos = new Map<string, T[]>();
  for (const t of tareas) {
    const k = t.maquina ?? SIN_MAQUINA;
    grupos.set(k, [...(grupos.get(k) ?? []), t]);
  }
  return [...grupos.entries()]
    .sort(([a], [b]) => (a === SIN_MAQUINA ? 1 : b === SIN_MAQUINA ? -1 : a.localeCompare(b, "es", { numeric: true })))
    .map(([maquina, ts]) => ({ maquina, tareas: ts }));
}
