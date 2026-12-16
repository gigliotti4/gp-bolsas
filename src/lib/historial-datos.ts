import "server-only";
import { and, count, desc, eq, gte, lt, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { historial, ordenesTrabajo, presupuestos, usuarios } from "@/db/schema";
import type { AccionHistorial, CambioHistorial, EntidadHistorial } from "./historial";

/** `db` o la transaccion en curso: el registro va en la misma transaccion que el cambio. */
type Ejecutor = Pick<typeof db, "insert">;

export type NuevoHistorial = {
  entidad: EntidadHistorial;
  entidadId: number;
  accion: AccionHistorial;
  usuarioId: number;
  resumen: string;
  cambios?: CambioHistorial[] | null;
  creadoEn?: Date;
};

export async function registrarHistorial(ejecutor: Ejecutor, fila: NuevoHistorial): Promise<void> {
  await ejecutor.insert(historial).values({
    ...fila,
    cambios: fila.cambios && fila.cambios.length > 0 ? fila.cambios : null,
  });
}

export type EntradaHistorial = {
  id: number;
  accion: AccionHistorial;
  usuario: string;
  resumen: string;
  cambios: CambioHistorial[] | null;
  creadoEn: Date;
};

/** Historial de un presupuesto o una OT, lo mas nuevo primero. */
export async function historialDe(entidad: EntidadHistorial, entidadId: number): Promise<EntradaHistorial[]> {
  return db
    .select({
      id: historial.id,
      accion: historial.accion,
      usuario: usuarios.nombre,
      resumen: historial.resumen,
      cambios: historial.cambios,
      creadoEn: historial.creadoEn,
    })
    .from(historial)
    .innerJoin(usuarios, eq(historial.usuarioId, usuarios.id))
    .where(and(eq(historial.entidad, entidad), eq(historial.entidadId, entidadId)))
    .orderBy(desc(historial.creadoEn), desc(historial.id));
}

export type FiltrosActividad = {
  usuarioId?: number;
  entidad?: EntidadHistorial;
  /** Fechas "AAAA-MM-DD" en hora de la fabrica; `hasta` incluye el dia. */
  desde?: string;
  hasta?: string;
  pagina?: number;
};

export const POR_PAGINA_ACTIVIDAD = 100;

/** Desde la medianoche de Buenos Aires (UTC-3, sin horario de verano). */
const inicioDelDia = (fecha: string) => new Date(`${fecha}T00:00:00-03:00`);

export type FilaActividad = EntradaHistorial & {
  entidad: EntidadHistorial;
  entidadId: number;
  /** Numero del presupuesto o de la OT; null si ya no existe. */
  numero: string | null;
};

/** Todo lo que hicieron los usuarios, filtrable, lo mas nuevo primero. */
export async function actividad(f: FiltrosActividad): Promise<{ filas: FilaActividad[]; total: number }> {
  const condiciones: SQL[] = [];
  if (f.usuarioId) condiciones.push(eq(historial.usuarioId, f.usuarioId));
  if (f.entidad) condiciones.push(eq(historial.entidad, f.entidad));
  if (f.desde) condiciones.push(gte(historial.creadoEn, inicioDelDia(f.desde)));
  if (f.hasta) {
    const fin = inicioDelDia(f.hasta);
    fin.setUTCDate(fin.getUTCDate() + 1);
    condiciones.push(lt(historial.creadoEn, fin));
  }
  const donde = condiciones.length > 0 ? and(...condiciones) : undefined;
  const pagina = Math.max(1, f.pagina ?? 1);

  const [filas, [{ total }]] = await Promise.all([
    db
      .select({
        id: historial.id,
        entidad: historial.entidad,
        entidadId: historial.entidadId,
        accion: historial.accion,
        usuario: usuarios.nombre,
        resumen: historial.resumen,
        cambios: historial.cambios,
        creadoEn: historial.creadoEn,
        numeroPresupuesto: presupuestos.numero,
        numeroOt: ordenesTrabajo.numero,
      })
      .from(historial)
      .innerJoin(usuarios, eq(historial.usuarioId, usuarios.id))
      .leftJoin(presupuestos, and(eq(historial.entidad, "presupuesto"), eq(presupuestos.id, historial.entidadId)))
      .leftJoin(ordenesTrabajo, and(eq(historial.entidad, "ot"), eq(ordenesTrabajo.id, historial.entidadId)))
      .where(donde)
      .orderBy(desc(historial.creadoEn), desc(historial.id))
      .limit(POR_PAGINA_ACTIVIDAD)
      .offset((pagina - 1) * POR_PAGINA_ACTIVIDAD),
    db.select({ total: count() }).from(historial).where(donde),
  ]);

  return {
    total,
    filas: filas.map(({ numeroPresupuesto, numeroOt, ...r }) => ({
      ...r,
      numero: r.entidad === "presupuesto" ? numeroPresupuesto : numeroOt,
    })),
  };
}
