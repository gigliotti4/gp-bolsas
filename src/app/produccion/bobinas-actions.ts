"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { ordenesTrabajo, otBobinas, otEtapas, otTramos } from "@/db/schema";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { bobinasPrevistas, leerBobina, siguienteNumeroBobina, usaBobinas } from "@/lib/ot/bobinas";
import { ETIQUETA_SECTOR, UNIDADES_POR_SECTOR, type Sector, type UnidadProducido } from "@/lib/ot/opciones";
import { numeroDeTexto } from "@/lib/facturacion";
import { registrarHistorial } from "@/lib/historial-datos";
import { esViolacionUnica } from "@/lib/db-errores";

export type BobinaState = { error?: string; ok?: string } | undefined;

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const fmt = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

class Rechazo extends Error {}

function revalidar(ordenId: number) {
  revalidatePath("/produccion", "layout");
  revalidatePath(`/ordenes/${ordenId}`);
  revalidatePath("/");
}

/** Bloquea la etapa y devuelve su tramo abierto: las bobinas se cargan con la maquina trabajando. */
async function etapaTrabajando(tx: Tx, etapaId: number, sector: Sector) {
  const [e] = await tx
    .select({ id: otEtapas.id, ordenId: otEtapas.ordenId, sector: otEtapas.sector, estado: otEtapas.estado })
    .from(otEtapas)
    .where(eq(otEtapas.id, etapaId))
    .for("update");
  if (!e || e.sector !== sector) throw new Rechazo("La tarea no existe.");
  if (e.estado !== "en_curso") throw new Rechazo("La máquina no está trabajando en esta tarea: iniciala o reanudala primero.");
  const [t] = await tx
    .select({ id: otTramos.id })
    .from(otTramos)
    .where(and(eq(otTramos.etapaId, etapaId), isNull(otTramos.fin)))
    .limit(1);
  if (!t) throw new Rechazo("La máquina no está trabajando en esta tarea: iniciala o reanudala primero.");
  return { etapa: e, tramoId: t.id };
}

/**
 * Si el tramo ya se cerro, lo producido ya se sumo: se corrige el tramo y la
 * etapa por la diferencia (en la unidad del tramo). Si sigue abierto no hace
 * falta: se suma al cerrarlo.
 */
async function ajustarTramoCerrado(tx: Tx, tramoId: number | null, delta: Partial<Record<UnidadProducido, number>>) {
  if (tramoId === null) return;
  const [t] = await tx
    .select({ fin: otTramos.fin, unidad: otTramos.unidad, producido: otTramos.producido, etapaId: otTramos.etapaId, sector: otEtapas.sector, unidadEtapa: otEtapas.unidadProducido, producidoEtapa: otEtapas.producido })
    .from(otTramos)
    .innerJoin(otEtapas, eq(otTramos.etapaId, otEtapas.id))
    .where(eq(otTramos.id, tramoId))
    .for("update");
  if (!t || t.fin === null) return;
  const unidad = t.unidad ?? t.unidadEtapa ?? UNIDADES_POR_SECTOR[t.sector][0];
  const d = delta[unidad] ?? 0;
  if (d === 0) return;
  const r = (n: number) => Math.max(0, Math.round(n * 1000) / 1000);
  await tx.update(otTramos).set({ producido: r((t.producido ?? 0) + d), unidad }).where(eq(otTramos.id, tramoId));
  if (t.unidadEtapa === null || t.unidadEtapa === unidad) {
    await tx
      .update(otEtapas)
      .set({ producido: r((t.producidoEtapa ?? 0) + d), unidadProducido: unidad, actualizadoEn: new Date() })
      .where(eq(otEtapas.id, t.etapaId));
  }
}

/** El tramo sigue abierto (la tablet puede deshacer lo que acaba de cargar). */
async function tramoAbiertoPorId(tx: Tx, tramoId: number | null): Promise<boolean> {
  if (tramoId === null) return false;
  const [t] = await tx.select({ fin: otTramos.fin }).from(otTramos).where(eq(otTramos.id, tramoId)).limit(1);
  return Boolean(t && t.fin === null);
}

async function ejecutar(fn: (tx: Tx) => Promise<{ ordenId: number; ok: string }>): Promise<BobinaState> {
  try {
    const r = await db.transaction(fn);
    revalidar(r.ordenId);
    return { ok: r.ok };
  } catch (e) {
    if (e instanceof Rechazo) return { error: e.message };
    if (esViolacionUnica(e)) return { error: "Otra tablet cargó una bobina al mismo tiempo. Probá de nuevo." };
    throw e;
  }
}

/** Extrusion: bobina terminada, con sus metros y su peso. Queda en el tramo abierto. */
export async function registrarBobina(_prev: BobinaState, formData: FormData): Promise<BobinaState> {
  const u = await requerirPermiso("produccion.tablet");
  const etapaId = Number(formData.get("etapaId"));
  if (!Number.isInteger(etapaId)) return { error: "Tarea inválida." };
  const leida = leerBobina({
    metros: numeroDeTexto(String(formData.get("metros") ?? "")),
    kg: numeroDeTexto(String(formData.get("kg") ?? "")),
  });
  if (!leida.ok) return { error: leida.error };
  if (!tienePermiso(u, "ordenes.editar") && u.sector !== "extrusion") return { error: "Las bobinas las carga extrusión." };

  return ejecutar(async (tx) => {
    const { etapa, tramoId } = await etapaTrabajando(tx, etapaId, "extrusion");
    const [o] = await tx.select({ datos: ordenesTrabajo.datos }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, etapa.ordenId));
    if (!o || !usaBobinas(o.datos)) throw new Rechazo("Esta OT no tiene metros por bobina: cargá lo producido al pausar o terminar.");
    const hechas = await tx.select({ numero: otBobinas.numero }).from(otBobinas).where(eq(otBobinas.ordenId, etapa.ordenId));
    const numero = siguienteNumeroBobina(hechas);
    await tx.insert(otBobinas).values({
      ordenId: etapa.ordenId,
      numero,
      metros: leida.metros,
      kg: leida.kg,
      extruidaEn: new Date(),
      extruidaPor: u.id,
      extrusionTramoId: tramoId,
    });
    const previstas = bobinasPrevistas(o.datos);
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: etapa.ordenId,
      accion: "etapa",
      usuarioId: u.id,
      resumen: `Extrusión: bobina ${numero}${previstas ? ` de ${previstas}` : ""} (${fmt.format(leida.metros)} m, ${fmt.format(leida.kg)} kg)`,
    });
    return { ordenId: etapa.ordenId, ok: `Bobina ${numero} cargada.` };
  });
}

/** Impresion: bobina impresa. Confeccion: bobina consumida. Queda en el tramo abierto. */
export async function marcarBobina(_prev: BobinaState, formData: FormData): Promise<BobinaState> {
  const u = await requerirPermiso("produccion.tablet");
  const etapaId = Number(formData.get("etapaId"));
  const bobinaId = Number(formData.get("bobinaId"));
  if (!Number.isInteger(etapaId) || !Number.isInteger(bobinaId)) return { error: "Elegí la bobina." };

  return ejecutar(async (tx) => {
    const [e0] = await tx.select({ sector: otEtapas.sector }).from(otEtapas).where(eq(otEtapas.id, etapaId));
    if (!e0 || e0.sector === "extrusion") throw new Rechazo("La tarea no existe.");
    if (!tienePermiso(u, "ordenes.editar") && u.sector !== e0.sector) throw new Rechazo("Esta tarea es de otro sector.");
    const sector = e0.sector;
    const { etapa, tramoId } = await etapaTrabajando(tx, etapaId, sector);
    const [b] = await tx.select().from(otBobinas).where(eq(otBobinas.id, bobinaId)).for("update");
    if (!b || b.ordenId !== etapa.ordenId) throw new Rechazo("Esa bobina no es de esta OT.");
    const ahora = new Date();
    if (sector === "impresion") {
      if (b.impresaEn) throw new Rechazo(`La bobina ${b.numero} ya está impresa.`);
      await tx.update(otBobinas).set({ impresaEn: ahora, impresaPor: u.id, impresionTramoId: tramoId }).where(eq(otBobinas.id, b.id));
    } else {
      if (b.consumidaEn) throw new Rechazo(`La bobina ${b.numero} ya se usó en confección.`);
      const [imp] = await tx.select({ id: otEtapas.id }).from(otEtapas).where(and(eq(otEtapas.ordenId, etapa.ordenId), eq(otEtapas.sector, "impresion")));
      if (imp && !b.impresaEn) throw new Rechazo(`La bobina ${b.numero} todavía no está impresa.`);
      await tx.update(otBobinas).set({ consumidaEn: ahora, consumidaPor: u.id, confeccionTramoId: tramoId }).where(eq(otBobinas.id, b.id));
    }
    const verbo = sector === "impresion" ? "imprimió" : "usó";
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: etapa.ordenId,
      accion: "etapa",
      usuarioId: u.id,
      resumen: `${ETIQUETA_SECTOR[sector]}: ${verbo} la bobina ${b.numero}`,
    });
    return { ordenId: etapa.ordenId, ok: `Bobina ${b.numero} ${sector === "impresion" ? "impresa" : "usada"}.` };
  });
}

/**
 * Deshace una bobina: en extrusion la borra (si todavia no se imprimio ni se
 * uso); en impresion o confeccion le saca la marca. La tablet del sector puede
 * hacerlo mientras el tramo sigue abierto; despues, quien supervisa.
 */
export async function quitarBobina(_prev: BobinaState, formData: FormData): Promise<BobinaState> {
  const u = await requerirPermiso("produccion.tablet", "ordenes.editar", "produccion.control");
  const bobinaId = Number(formData.get("bobinaId"));
  const sector = String(formData.get("sector")) as Sector;
  if (!Number.isInteger(bobinaId) || !["extrusion", "impresion", "confeccion"].includes(sector)) return { error: "Bobina inválida." };
  const supervisa = tienePermiso(u, "ordenes.editar") || tienePermiso(u, "produccion.control");

  return ejecutar(async (tx) => {
    const [b] = await tx.select().from(otBobinas).where(eq(otBobinas.id, bobinaId)).for("update");
    if (!b) throw new Rechazo("La bobina ya no existe.");
    const tramoId = sector === "extrusion" ? b.extrusionTramoId : sector === "impresion" ? b.impresionTramoId : b.confeccionTramoId;
    const puede = supervisa || (tienePermiso(u, "produccion.tablet") && u.sector === sector && (await tramoAbiertoPorId(tx, tramoId)));
    if (!puede) throw new Rechazo("Ese tramo ya se cerró: pedile al encargado que lo corrija.");

    let resumen: string;
    if (sector === "extrusion") {
      if (b.impresaEn || b.consumidaEn) throw new Rechazo(`La bobina ${b.numero} ya pasó a ${b.consumidaEn ? "confección" : "impresión"}: primero sacale esa marca.`);
      await tx.delete(otBobinas).where(eq(otBobinas.id, b.id));
      await ajustarTramoCerrado(tx, tramoId, { kg: -b.kg });
      resumen = `Extrusión: borró la bobina ${b.numero} (${fmt.format(b.metros)} m, ${fmt.format(b.kg)} kg)`;
    } else if (sector === "impresion") {
      if (!b.impresaEn) throw new Rechazo(`La bobina ${b.numero} no está impresa.`);
      if (b.consumidaEn) throw new Rechazo(`La bobina ${b.numero} ya se usó en confección: primero sacale esa marca.`);
      await tx.update(otBobinas).set({ impresaEn: null, impresaPor: null, impresionTramoId: null }).where(eq(otBobinas.id, b.id));
      await ajustarTramoCerrado(tx, tramoId, { m: -b.metros, kg: -b.kg });
      resumen = `Impresión: sacó la marca de impresa a la bobina ${b.numero}`;
    } else {
      if (!b.consumidaEn) throw new Rechazo(`La bobina ${b.numero} no está usada.`);
      await tx.update(otBobinas).set({ consumidaEn: null, consumidaPor: null, confeccionTramoId: null }).where(eq(otBobinas.id, b.id));
      resumen = `Confección: sacó la marca de usada a la bobina ${b.numero}`;
    }
    await registrarHistorial(tx, { entidad: "ot", entidadId: b.ordenId, accion: "etapa", usuarioId: u.id, resumen });
    return { ordenId: b.ordenId, ok: "Listo." };
  });
}

/** Corrige los metros y el peso de una bobina; si sus tramos ya cerraron, se ajusta lo producido. */
export async function editarBobina(_prev: BobinaState, formData: FormData): Promise<BobinaState> {
  const u = await requerirPermiso("produccion.tablet", "ordenes.editar", "produccion.control");
  const bobinaId = Number(formData.get("bobinaId"));
  if (!Number.isInteger(bobinaId)) return { error: "Bobina inválida." };
  const leida = leerBobina({
    metros: numeroDeTexto(String(formData.get("metros") ?? "")),
    kg: numeroDeTexto(String(formData.get("kg") ?? "")),
  });
  if (!leida.ok) return { error: leida.error };
  const supervisa = tienePermiso(u, "ordenes.editar") || tienePermiso(u, "produccion.control");

  return ejecutar(async (tx) => {
    const [b] = await tx.select().from(otBobinas).where(eq(otBobinas.id, bobinaId)).for("update");
    if (!b) throw new Rechazo("La bobina ya no existe.");
    const puede =
      supervisa || (tienePermiso(u, "produccion.tablet") && u.sector === "extrusion" && !b.impresaEn && (await tramoAbiertoPorId(tx, b.extrusionTramoId)));
    if (!puede) throw new Rechazo("Ese tramo ya se cerró: pedile al encargado que lo corrija.");
    const dk = leida.kg - b.kg;
    const dm = leida.metros - b.metros;
    if (dk === 0 && dm === 0) return { ordenId: b.ordenId, ok: "Sin cambios." };
    await tx.update(otBobinas).set({ metros: leida.metros, kg: leida.kg }).where(eq(otBobinas.id, b.id));
    await ajustarTramoCerrado(tx, b.extrusionTramoId, { kg: dk });
    await ajustarTramoCerrado(tx, b.impresionTramoId, { m: dm, kg: dk });
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: b.ordenId,
      accion: "etapa",
      usuarioId: u.id,
      resumen: `Extrusión: corrigió la bobina ${b.numero}`,
      cambios: [
        ...(dm !== 0 ? [{ campo: `Bobina ${b.numero} · Metros`, antes: fmt.format(b.metros), despues: fmt.format(leida.metros) }] : []),
        ...(dk !== 0 ? [{ campo: `Bobina ${b.numero} · Kg`, antes: fmt.format(b.kg), despues: fmt.format(leida.kg) }] : []),
      ],
    });
    return { ordenId: b.ordenId, ok: `Bobina ${b.numero} corregida.` };
  });
}
