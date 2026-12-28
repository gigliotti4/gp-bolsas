import "server-only";
import { and, asc, desc, eq, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientes, ordenesTrabajo, otEtapas } from "@/db/schema";
import { resumenesBobinas } from "./bobinas-datos";
import { bobinasDelSector, bobinasPrevistas, textoAvanceBobinas, usaBobinas } from "./ot/bobinas";
import type { EstadoEtapa, Sector } from "./ot/opciones";
import { colaSector } from "./produccion";
import {
  columnaAdministracion,
  columnaConfeccion,
  columnaExtrusion,
  columnaImpresion,
  DIAS_FINALIZADAS,
  descripcionTarjeta,
  numeroCorto,
  sectorActual,
  TABLEROS,
  type Tablero,
} from "./tablero-ot";

export type TarjetaOt = {
  id: number;
  numero: string;
  numeroCorto: string;
  cliente: string;
  descripcion: string;
  fechaEntrega: string;
  urgente: boolean;
  columna: string;
  /** La etapa del sector en el tablero de un sector; null en pendientes y en Administracion. */
  etapa: { estado: EstadoEtapa; maquina: string | null; operario: string | null; problema: boolean } | null;
  /** "3 de 6 bobinas" del sector, en las OT por bobinas. */
  bobinas: string | null;
};

const urgenteSql = sql<boolean>`coalesce(${ordenesTrabajo.datos}->>'prioridad', '') = 'Urgente'`;

/** Las tarjetas de un tablero, urgentes primero y despues por entrega. */
export async function tarjetasDeTablero(t: Tablero, ahora: Date): Promise<TarjetaOt[]> {
  if (t === "administracion") return tarjetasAdministracion(ahora);
  const sector: Sector = t;
  const tarjetas: TarjetaOt[] = [];

  // Extrusion recibe tambien las OT todavia pendientes ("Pendiente revision").
  if (sector === "extrusion") {
    const pendientes = await db
      .select({
        id: ordenesTrabajo.id,
        numero: ordenesTrabajo.numero,
        cliente: clientes.razonSocial,
        fechaEntrega: ordenesTrabajo.fechaEntrega,
        datos: ordenesTrabajo.datos,
        calculo: ordenesTrabajo.calculo,
        urgente: urgenteSql,
      })
      .from(ordenesTrabajo)
      .innerJoin(clientes, eq(ordenesTrabajo.clienteId, clientes.id))
      .where(eq(ordenesTrabajo.estado, "pendiente"))
      .orderBy(desc(urgenteSql), asc(ordenesTrabajo.fechaEntrega), asc(ordenesTrabajo.numero));
    for (const o of pendientes) {
      tarjetas.push({
        id: o.id,
        numero: o.numero,
        numeroCorto: numeroCorto(o.numero),
        cliente: o.cliente,
        descripcion: descripcionTarjeta(o.datos, o.calculo),
        fechaEntrega: o.fechaEntrega,
        urgente: Boolean(o.urgente),
        columna: "pendiente",
        etapa: null,
        bobinas: null,
      });
    }
  }

  // En produccion: las OT cuya etapa sin terminar es la de este sector (las anteriores ya terminaron).
  const cola = (await colaSector(sector)).filter((x) => x.habilitada);
  const resumenes = await resumenesBobinas(cola.map((x) => x.orden.id));
  for (const x of cola) {
    const d = x.orden.datos;
    // Extrusion de un tercero: arrancada sin maquina (la tablet la guarda sin maquina).
    const tercero = sector === "extrusion" && x.etapa.estado !== "pendiente" && x.etapa.maquinaId === null;
    const columna =
      sector === "extrusion" ? columnaExtrusion(d, tercero) : sector === "impresion" ? columnaImpresion(d, x.etapa.estado) : columnaConfeccion(d);
    const r = resumenes.get(x.orden.id);
    tarjetas.push({
      id: x.orden.id,
      numero: x.orden.numero,
      numeroCorto: numeroCorto(x.orden.numero),
      cliente: x.cliente,
      descripcion: descripcionTarjeta(d, x.orden.calculo),
      fechaEntrega: x.orden.fechaEntrega,
      urgente: d.prioridad === "Urgente",
      columna,
      etapa: { estado: x.etapa.estado, maquina: x.maquina, operario: x.operario, problema: x.etapa.problema },
      bobinas: usaBobinas(d) ? textoAvanceBobinas(r ? bobinasDelSector(r, sector) : 0, bobinasPrevistas(d)) : null,
    });
  }
  return tarjetas;
}

/** OT terminadas por su estado de administracion; las finalizadas, solo las de los ultimos dias. */
async function tarjetasAdministracion(ahora: Date): Promise<TarjetaOt[]> {
  const desde = new Date(ahora.getTime() - DIAS_FINALIZADAS * 86_400_000);
  const filas = await db
    .select({
      id: ordenesTrabajo.id,
      numero: ordenesTrabajo.numero,
      cliente: clientes.razonSocial,
      fechaEntrega: ordenesTrabajo.fechaEntrega,
      datos: ordenesTrabajo.datos,
      calculo: ordenesTrabajo.calculo,
      estadoAdmin: ordenesTrabajo.estadoAdmin,
      urgente: urgenteSql,
    })
    .from(ordenesTrabajo)
    .innerJoin(clientes, eq(ordenesTrabajo.clienteId, clientes.id))
    .where(
      and(
        eq(ordenesTrabajo.estado, "terminada"),
        or(isNull(ordenesTrabajo.estadoAdmin), ne(ordenesTrabajo.estadoAdmin, "finalizado"), gte(ordenesTrabajo.actualizadoEn, desde)),
      ),
    )
    .orderBy(desc(urgenteSql), asc(ordenesTrabajo.fechaEntrega), asc(ordenesTrabajo.numero));
  return filas.map((o) => ({
    id: o.id,
    numero: o.numero,
    numeroCorto: numeroCorto(o.numero),
    cliente: o.cliente,
    descripcion: descripcionTarjeta(o.datos, o.calculo),
    fechaEntrega: o.fechaEntrega,
    urgente: Boolean(o.urgente),
    columna: columnaAdministracion(o.estadoAdmin),
    etapa: null,
    bobinas: null,
  }));
}

/** Cuantas OT hay en cada tablero, para las pestañas. */
export async function cantidadesPorTablero(ahora: Date): Promise<Record<Tablero, number>> {
  const r = Object.fromEntries(TABLEROS.map((t) => [t, 0])) as Record<Tablero, number>;
  const desde = new Date(ahora.getTime() - DIAS_FINALIZADAS * 86_400_000);
  const [ots, etapas] = await Promise.all([
    db
      .select({ id: ordenesTrabajo.id, estado: ordenesTrabajo.estado })
      .from(ordenesTrabajo)
      .where(
        or(
          inArray(ordenesTrabajo.estado, ["pendiente", "en_produccion"]),
          and(
            eq(ordenesTrabajo.estado, "terminada"),
            or(isNull(ordenesTrabajo.estadoAdmin), ne(ordenesTrabajo.estadoAdmin, "finalizado"), gte(ordenesTrabajo.actualizadoEn, desde)),
          ),
        ),
      ),
    db
      .select({ ordenId: otEtapas.ordenId, sector: otEtapas.sector, estado: otEtapas.estado, orden: otEtapas.orden })
      .from(otEtapas)
      .innerJoin(ordenesTrabajo, eq(otEtapas.ordenId, ordenesTrabajo.id))
      .where(eq(ordenesTrabajo.estado, "en_produccion")),
  ]);
  for (const o of ots) {
    if (o.estado === "pendiente") r.extrusion += 1;
    else if (o.estado === "terminada") r.administracion += 1;
    else {
      const s = sectorActual(etapas.filter((e) => e.ordenId === o.id));
      if (s) r[s] += 1;
    }
  }
  return r;
}
