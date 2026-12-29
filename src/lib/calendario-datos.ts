import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { calendarioPlanta, controlAjustes, maquinas, metasExtrusion } from "@/db/schema";
import type { Plan } from "./calendario";

/** Los cierres cargados, por fecha, con el nombre de la maquina si son de una. */
export async function listarCierres() {
  return db
    .select({
      id: calendarioPlanta.id,
      desde: calendarioPlanta.desde,
      hasta: calendarioPlanta.hasta,
      maquinaId: calendarioPlanta.maquinaId,
      motivo: calendarioPlanta.motivo,
      detalle: calendarioPlanta.detalle,
      maquina: maquinas.nombre,
    })
    .from(calendarioPlanta)
    .leftJoin(maquinas, eq(calendarioPlanta.maquinaId, maquinas.id))
    .orderBy(asc(calendarioPlanta.desde), asc(calendarioPlanta.id));
}

/** Calendario, metas e inicio de la medicion: contra que se compara lo producido en /control. */
export async function planDeControl(): Promise<Omit<Plan, "cierres"> & { cierres: Awaited<ReturnType<typeof listarCierres>> }> {
  const [cierres, metas, [ajustes]] = await Promise.all([
    listarCierres(),
    db.select({ mes: metasExtrusion.mes, kg: metasExtrusion.kg }).from(metasExtrusion).orderBy(desc(metasExtrusion.mes)),
    db.select({ medicionDesde: controlAjustes.medicionDesde }).from(controlAjustes).where(eq(controlAjustes.id, 1)),
  ]);
  return { cierres, metas, medicionDesde: ajustes?.medicionDesde ?? null };
}
