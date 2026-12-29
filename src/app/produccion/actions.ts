"use server";

import { and, eq, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/db";
import { ordenesTrabajo, otBobinas, otEtapas, otTramos } from "@/db/schema";
import { cargaPorBobinas, tramosConBobinas, usaBobinas } from "@/lib/ot/bobinas";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import {
  ACCIONES_ETAPA,
  accionesDisponibles,
  accionesSegunOt,
  aplicarAccion,
  estadoOtDerivado,
  estaHabilitada,
  lineaObservacion,
  type AccionEtapa,
} from "@/lib/ot/etapas";
import { ETIQUETA_ESTADO_OT, ETIQUETA_SECTOR, ETIQUETA_UNIDAD, UNIDADES_POR_SECTOR } from "@/lib/ot/opciones";
import { ETIQUETA_MOTIVO, leerCarga, planTramos, leerEdicionCarga, textoCarga, totalesConCambio, type Carga } from "@/lib/ot/tramos";
import { registrarHistorial } from "@/lib/historial-datos";
import { numeroDeTexto } from "@/lib/facturacion";
import { elegirMaquinaInicio, elegirOperario } from "@/lib/maquinas";
import { listarMaquinas, listarOperarios } from "@/lib/maquinas-datos";
import { guardarPlanTramos, TramoCambio, tramoAbierto } from "@/lib/tramos-datos";
import { esViolacionUnica } from "@/lib/db-errores";

const numeroAr = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const formatoAr = (n: number) => numeroAr.format(n);

export type EtapaState = { error?: string; ok?: string } | undefined;

/**
 * Agrega una linea a las observaciones en la misma sentencia SQL, sin leerlas
 * antes: si dos tablets escriben a la vez no se pierde ninguna.
 */
const anexarEnSql = (linea: string) =>
  sql`case when ${otEtapas.observaciones} is null or ${otEtapas.observaciones} = '' then ${linea} else ${otEtapas.observaciones} || ${"\n" + linea} end`;

class OrdenCambio extends Error {}

function revalidarTarea(etapaId: number, ordenId: number) {
  revalidatePath("/produccion");
  revalidatePath(`/produccion/${etapaId}`);
  revalidatePath("/ordenes");
  revalidatePath(`/ordenes/${ordenId}`);
}

const MENSAJES: Record<AccionEtapa, string> = {
  iniciar: "Tarea iniciada.",
  pausar: "Tarea pausada.",
  reanudar: "Tarea reanudada.",
  turno: "Cambio de turno registrado.",
  terminar: "Tarea terminada.",
  reabrir: "Tarea reabierta.",
};

/**
 * Iniciar / pausar / reanudar / cambio de turno / terminar / reabrir una
 * etapa. El operario solo toca las de su sector y solo si estan habilitadas;
 * el admin puede forzar. Cada arranque abre un tramo (maquina y quien
 * trabaja) y cada pausa, cambio de turno o fin lo cierra con lo producido y
 * el scrap desde la carga anterior, que se suman a la etapa. Al terminar la
 * ultima etapa la OT pasa a terminada.
 */
export async function accionEtapa(_prev: EtapaState, formData: FormData): Promise<EtapaState> {
  const u = await requerirPermiso("produccion.tablet");
  const esAdmin = tienePermiso(u, "ordenes.editar"); // supervisa la produccion
  const etapaId = Number(formData.get("etapaId"));
  const accion = String(formData.get("accion")) as AccionEtapa;
  if (!Number.isInteger(etapaId)) return { error: "Tarea inválida." };
  if (!(ACCIONES_ETAPA as readonly string[]).includes(accion)) return { error: "Acción inválida." };

  const [etapa] = await db.select().from(otEtapas).where(eq(otEtapas.id, etapaId)).limit(1);
  if (!etapa) return { error: "La tarea no existe." };
  if (!esAdmin && etapa.sector !== u.sector) return { error: "Esta tarea es de otro sector." };

  const [ot] = await db.select({ estado: ordenesTrabajo.estado, datos: ordenesTrabajo.datos }).from(ordenesTrabajo).where(eq(ordenesTrabajo.id, etapa.ordenId)).limit(1);
  if (!ot) return { error: "La orden no existe." };
  // Pendiente o cancelada: nada. Terminada: solo reabrir (vuelve a produccion).
  if (!accionesSegunOt(ot.estado, [accion]).includes(accion)) {
    return { error: ot.estado === "terminada" ? "La orden está terminada: solo se puede reabrir una etapa." : "La orden no está en producción." };
  }

  const todas = await db.select().from(otEtapas).where(eq(otEtapas.ordenId, etapa.ordenId));
  const habilitada = estaHabilitada(etapa, todas);
  if (!accionesDisponibles(etapa, { habilitada, esAdmin }).includes(accion)) {
    return { error: habilitada ? "Esa acción no corresponde al estado de la tarea." : "Todavía no terminó la etapa anterior." };
  }

  // Pausar, cambio de turno y terminar cierran el tramo: piden lo producido desde la carga anterior.
  // En extrusion e impresion de una OT por bobinas, lo producido es la suma de las bobinas del tramo
  // (`cargaPorBobinas` dice cuando; si no, se escribe a mano).
  let carga: Carga | undefined;
  let porBobinas: { tramoId: number | null; producido: number | null } | undefined;
  if (accion === "pausar" || accion === "turno" || accion === "terminar") {
    let producidoForm = numeroDeTexto(String(formData.get("producido") ?? ""));
    let unidadForm = String(formData.get("unidad") ?? "");
    if (etapa.sector !== "confeccion" && usaBobinas(ot.datos)) {
      const abiertoAntes = await tramoAbierto(db, etapaId);
      const bobinas = await db.select().from(otBobinas).where(eq(otBobinas.ordenId, etapa.ordenId));
      const p = cargaPorBobinas({ datos: ot.datos, bobinas, sector: etapa.sector, tramoAbiertoId: abiertoAntes?.id ?? null, unidadEtapa: etapa.unidadProducido });
      if (p) {
        // La pantalla quedo vieja y pidio lo producido a mano: no se descarta sin avisar.
        if (formData.get("producido") !== null) return { error: "Lo producido de esta tarea sale de las bobinas cargadas. Recargá la pantalla." };
        producidoForm = p.producido;
        unidadForm = p.unidad;
      }
      porBobinas = { tramoId: abiertoAntes?.id ?? null, producido: p?.producido ?? null };
    }
    const r = leerCarga(
      {
        producido: producidoForm,
        unidad: unidadForm,
        scrap: numeroDeTexto(String(formData.get("scrap") ?? "")),
        motivo: String(formData.get("motivo") ?? ""),
        nota: String(formData.get("nota") ?? ""),
      },
      {
        sector: etapa.sector,
        tipo: accion,
        unidadEtapa: etapa.unidadProducido,
        // Terminar una pausada: lo producido ya se cargo al pausar.
        producidoOpcional: accion === "terminar" && etapa.estado === "pausada",
      },
    );
    if (!r.ok) return { error: r.error };
    carga = r.carga;
  }

  // Al arrancar se registra en que maquina (validada contra las activas del sector) y quien trabaja.
  let maquina: { id: number | null; nombre: string | null } | undefined;
  if (accion === "iniciar" || accion === "reanudar") {
    const lista = await listarMaquinas();
    const elegida = elegirMaquinaInicio(String(formData.get("maquina") ?? ""), lista, etapa.sector);
    if (!elegida.ok) return { error: elegida.error };
    maquina = { id: elegida.maquinaId, nombre: lista.find((m) => m.id === elegida.maquinaId)?.nombre ?? null };
  }
  let operario: { id: number | null; nombre: string | null } | undefined;
  if (accion === "iniciar" || accion === "reanudar" || accion === "turno") {
    const gente = await listarOperarios();
    const elegido = elegirOperario(String(formData.get("operario") ?? ""), gente, etapa.sector);
    if (!elegido.ok) return { error: elegido.error };
    operario = { id: elegido.operarioId, nombre: gente.find((o) => o.id === elegido.operarioId)?.nombre ?? null };
  }

  const ahora = new Date();
  const r = aplicarAccion(etapa, accion, ahora);
  if (!r.ok) return { error: r.error };

  // La nota de la carga va a las observaciones de la etapa (en SQL, ver anexarEnSql).
  const textoNota = carga?.nota ? (carga.motivo ? `Parada (${ETIQUETA_MOTIVO[carga.motivo].toLowerCase()}): ${carga.nota}` : carga.nota) : "";
  const lineaNota = lineaObservacion(textoNota, ahora);
  let ok: boolean;
  try {
    ok = await db.transaction(async (tx) => {
      // Si otra tablet cambio la tarea mientras tanto (o se toco dos veces), no se pisa.
      const filas = await tx
        .update(otEtapas)
        .set({
          ...r.cambios,
          ...(maquina ? { maquinaId: maquina.id } : {}),
          ...(carga
            ? {
                producido: sql`coalesce(${otEtapas.producido}, 0) + ${carga.producido}`,
                unidadProducido: carga.unidad,
                merma: sql`coalesce(${otEtapas.merma}, 0) + ${carga.scrap}`,
              }
            : {}),
          ...(lineaNota ? { observaciones: anexarEnSql(lineaNota) } : {}),
          actualizadoEn: ahora,
        })
        .where(
          and(
            eq(otEtapas.id, etapaId),
            eq(otEtapas.estado, etapa.estado),
            etapa.ultimoInicioEn ? eq(otEtapas.ultimoInicioEn, etapa.ultimoInicioEn) : isNull(otEtapas.ultimoInicioEn),
          ),
        )
        .returning({ producido: otEtapas.producido, merma: otEtapas.merma, unidad: otEtapas.unidadProducido });
      if (filas.length === 0) return false;

      // El tramo abierto se lee despues de bloquear la etapa: dos tablets no cierran el mismo.
      const abierto = await tramoAbierto(tx, etapaId);
      if (porBobinas) {
        // Si entro una bobina mientras tanto, lo producido ya no es el que se leyo: que recargue.
        if ((abierto?.id ?? null) !== porBobinas.tramoId) throw new TramoCambio();
        const bobinas = await tx.select().from(otBobinas).where(eq(otBobinas.ordenId, etapa.ordenId));
        const p = cargaPorBobinas({ datos: ot.datos, bobinas, sector: etapa.sector, tramoAbiertoId: abierto?.id ?? null, unidadEtapa: etapa.unidadProducido });
        if ((p?.producido ?? null) !== porBobinas.producido) throw new TramoCambio();
      }
      const plan = planTramos({
        accion,
        ahora,
        abierto,
        etapa: { estado: etapa.estado, ultimoInicioEn: etapa.ultimoInicioEn, maquinaId: etapa.maquinaId },
        maquinaId: maquina?.id ?? null,
        operarioId: operario?.id ?? null,
        carga,
      });
      await guardarPlanTramos(tx, etapaId, plan);

      const actualizadas = todas.map((e) => (e.id === etapaId ? { ...e, ...r.cambios } : e));
      const derivado = estadoOtDerivado(actualizadas);
      if (derivado !== ot.estado) {
        // Si alguien cancelo la OT en el medio, no se la revive: se deshace todo.
        const otFilas = await tx
          .update(ordenesTrabajo)
          // Al terminar (tambien despues de reabrirla) arranca de nuevo en "Terminado en produccion" del tablero.
          .set({ estado: derivado, actualizadoEn: ahora, ...(derivado === "terminada" ? { estadoAdmin: null } : {}) })
          .where(and(eq(ordenesTrabajo.id, etapa.ordenId), eq(ordenesTrabajo.estado, ot.estado)))
          .returning({ id: ordenesTrabajo.id });
        if (otFilas.length === 0) throw new OrdenCambio();
      }

      const sector = ETIQUETA_SECTOR[etapa.sector];
      const dondeQuien =
        (maquina ? (maquina.nombre ? ` en ${maquina.nombre}` : etapa.sector === "extrusion" ? " fuera de planta (tercero)" : "") : "") +
        (operario?.nombre ? ` con ${operario.nombre}` : "");
      const cargado = carga ? textoCarga(carga, formatoAr) : "";
      let resumen: string;
      switch (accion) {
        case "iniciar":
          resumen = `${sector}: inició la etapa${dondeQuien}`;
          break;
        case "reanudar":
          resumen = `${sector}: reanudó la etapa${dondeQuien}`;
          break;
        case "pausar":
          resumen = `${sector}: pausó la etapa (${carga?.motivo ? ETIQUETA_MOTIVO[carga.motivo].toLowerCase() + "; " : ""}${cargado})`;
          break;
        case "turno":
          resumen = `${sector}: cambio de turno${operario?.nombre ? `, entra ${operario.nombre}` : ""} (${cargado})`;
          break;
        case "terminar": {
          const total = filas[0];
          resumen = `${sector}: terminó la etapa (${cargado}`;
          if (total.producido !== null && total.unidad) {
            resumen += `; total ${formatoAr(total.producido)} ${ETIQUETA_UNIDAD[total.unidad]}, scrap ${formatoAr(total.merma ?? 0)} kg`;
          }
          resumen += ")";
          break;
        }
        case "reabrir":
          resumen = `${sector}: reabrió la etapa`;
          break;
      }
      if (derivado !== ot.estado) resumen += `; la OT pasó a ${ETIQUETA_ESTADO_OT[derivado]}`;
      await registrarHistorial(tx, { entidad: "ot", entidadId: etapa.ordenId, accion: "etapa", usuarioId: u.id, resumen, creadoEn: ahora });
      return true;
    });
  } catch (e) {
    if (e instanceof OrdenCambio) return { error: "La orden cambió de estado mientras tanto. Recargá la pantalla." };
    if (e instanceof TramoCambio || esViolacionUnica(e)) return { error: "Otra tablet modificó esta tarea. Recargá la pantalla." };
    throw e;
  }
  if (!ok) return { error: "Otra tablet modificó esta tarea. Recargá la pantalla." };

  revalidarTarea(etapaId, etapa.ordenId);
  return { ok: MENSAJES[accion] };
}

const notaProblema = z.string().trim().min(1, "Contá qué pasó.").max(500, "Máximo 500 caracteres.");

async function etapaDelUsuario(etapaId: number) {
  const u = await requerirPermiso("produccion.tablet");
  if (!Number.isInteger(etapaId)) return { error: "Tarea inválida." as const };
  const [etapa] = await db.select().from(otEtapas).where(eq(otEtapas.id, etapaId)).limit(1);
  if (!etapa) return { error: "La tarea no existe." as const };
  if (!tienePermiso(u, "ordenes.editar") && etapa.sector !== u.sector) return { error: "Esta tarea es de otro sector." as const };
  return { etapa, u };
}

/** "Hay un problema": marca la tarea y anexa la nota. La ve el encargado en /ordenes. */
export async function marcarProblema(_prev: EtapaState, formData: FormData): Promise<EtapaState> {
  const r = await etapaDelUsuario(Number(formData.get("etapaId")));
  if ("error" in r) return { error: r.error };
  const nota = notaProblema.safeParse(formData.get("nota"));
  if (!nota.success) return { error: nota.error.issues[0].message };
  const ahora = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(otEtapas)
      .set({
        problema: true,
        problemaNota: nota.data,
        observaciones: anexarEnSql(lineaObservacion(`PROBLEMA: ${nota.data}`, ahora)!),
        actualizadoEn: ahora,
      })
      .where(eq(otEtapas.id, r.etapa.id));
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: r.etapa.ordenId,
      accion: "etapa",
      usuarioId: r.u.id,
      resumen: `${ETIQUETA_SECTOR[r.etapa.sector]}: avisó un problema: ${nota.data}`,
      creadoEn: ahora,
    });
  });
  revalidarTarea(r.etapa.id, r.etapa.ordenId);
  return { ok: "Se avisó al encargado." };
}

/** Observacion suelta del operario, con hora. */
export async function agregarObservacionEtapa(_prev: EtapaState, formData: FormData): Promise<EtapaState> {
  const r = await etapaDelUsuario(Number(formData.get("etapaId")));
  if ("error" in r) return { error: r.error };
  const nota = notaProblema.safeParse(formData.get("nota"));
  if (!nota.success) return { error: nota.error.issues[0].message };
  const ahora = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(otEtapas)
      .set({ observaciones: anexarEnSql(lineaObservacion(nota.data, ahora)!), actualizadoEn: ahora })
      .where(eq(otEtapas.id, r.etapa.id));
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: r.etapa.ordenId,
      accion: "etapa",
      usuarioId: r.u.id,
      resumen: `${ETIQUETA_SECTOR[r.etapa.sector]}: observación: ${nota.data}`,
      creadoEn: ahora,
    });
  });
  revalidarTarea(r.etapa.id, r.etapa.ordenId);
  return { ok: "Observación guardada." };
}

/** El admin da por resuelto el problema; la nota queda en las observaciones. */
export async function resolverProblema(formData: FormData) {
  const usuario = await requerirPermiso("ordenes.editar");
  const etapaId = Number(formData.get("etapaId"));
  if (!Number.isInteger(etapaId)) return;
  const fila = await db.transaction(async (tx) => {
    const [f] = await tx
      .update(otEtapas)
      .set({ problema: false, actualizadoEn: new Date() })
      .where(and(eq(otEtapas.id, etapaId), eq(otEtapas.problema, true)))
      .returning({ ordenId: otEtapas.ordenId, sector: otEtapas.sector });
    if (f) {
      await registrarHistorial(tx, {
        entidad: "ot",
        entidadId: f.ordenId,
        accion: "etapa",
        usuarioId: usuario.id,
        resumen: `${ETIQUETA_SECTOR[f.sector]}: dio por resuelto el problema`,
      });
    }
    return f;
  });
  if (fila) revalidarTarea(etapaId, fila.ordenId);
}

export type BorrarCargaState = { error?: string; ok?: boolean } | undefined;

/**
 * Borra la carga (lo producido y el scrap) de un tramo cerrado, p. ej. si se
 * cargo dos veces lo mismo, y la resta del total de la etapa. El tiempo
 * trabajado queda: solo se borra lo cargado. Va al historial de la OT.
 */
export async function borrarCarga(_prev: BorrarCargaState, formData: FormData): Promise<BorrarCargaState> {
  return cambiarCarga(Number(formData.get("tramoId")), null);
}

/**
 * Corrige lo producido y el scrap de un tramo cerrado; el total de la etapa se
 * ajusta por la diferencia. En un tramo con bobinas el formulario trae solo el
 * scrap: lo producido se corrige en la bobina.
 */
export async function editarCarga(_prev: BorrarCargaState, formData: FormData): Promise<BorrarCargaState> {
  const soloScrap = formData.get("producido") === null;
  const r = leerEdicionCarga({
    producido: soloScrap ? 0 : numeroDeTexto(String(formData.get("producido"))),
    scrap: numeroDeTexto(String(formData.get("scrap") ?? "")),
  });
  if (!r.ok) return { error: r.error };
  return cambiarCarga(Number(formData.get("tramoId")), { producido: soloScrap ? null : r.producido, scrap: r.scrap });
}

/** `nueva` null: borrar la carga. `producido` null: queda el que estaba (tramos con bobinas). */
async function cambiarCarga(tramoId: number, nueva: { producido: number | null; scrap: number } | null): Promise<BorrarCargaState> {
  const u = await requerirPermiso("ordenes.editar", "produccion.control");
  if (!Number.isInteger(tramoId)) return { error: "Carga inválida." };
  const fmt = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });

  const resultado = await db.transaction(async (tx) => {
    const [t] = await tx
      .select({
        id: otTramos.id,
        etapaId: otTramos.etapaId,
        fin: otTramos.fin,
        producido: otTramos.producido,
        unidad: otTramos.unidad,
        scrap: otTramos.scrap,
        ordenId: otEtapas.ordenId,
        sector: otEtapas.sector,
      })
      .from(otTramos)
      .innerJoin(otEtapas, eq(otTramos.etapaId, otEtapas.id))
      .where(eq(otTramos.id, tramoId))
      .limit(1);
    if (!t) return { error: "La carga no existe." };
    if (t.fin === null) return { error: "Esa máquina sigue trabajando: la carga se hace al pausar o terminar." };
    if (nueva === null && t.producido === null && t.scrap === null) return { error: "Esa carga ya está borrada." };

    // Bloquea la etapa para ajustar el total vigente.
    const [e] = await tx
      .select({ producido: otEtapas.producido, unidadProducido: otEtapas.unidadProducido, merma: otEtapas.merma })
      .from(otEtapas)
      .where(eq(otEtapas.id, t.etapaId))
      .for("update");
    if (!e) return { error: "La etapa ya no existe." };
    const bobinas = await tx
      .select({ extrusionTramoId: otBobinas.extrusionTramoId, impresionTramoId: otBobinas.impresionTramoId })
      .from(otBobinas)
      .where(eq(otBobinas.ordenId, t.ordenId));
    if (tramosConBobinas(bobinas).has(tramoId)) {
      if (nueva === null || nueva.producido !== null) return { error: "Lo producido de este tramo sale de sus bobinas: corregí o borrá la bobina. Acá se cambia solo el scrap." };
    } else if (nueva && nueva.producido === null) {
      return { error: "Falta lo producido. Recargá la página." };
    }

    const unidad = t.unidad ?? e.unidadProducido ?? UNIDADES_POR_SECTOR[t.sector][0];
    const antes = { producido: t.producido, unidad: t.unidad, scrap: t.scrap };
    const despues = nueva
      ? nueva.producido === null
        ? { producido: t.producido, unidad: t.unidad, scrap: nueva.scrap }
        : { producido: nueva.producido, unidad, scrap: nueva.scrap }
      : { producido: null, unidad: null, scrap: null };
    const texto = (c: typeof antes) =>
      c.producido === null && c.scrap === null ? "sin carga" : textoCarga({ producido: c.producido ?? 0, unidad: c.unidad ?? unidad, scrap: c.scrap ?? 0 }, (n) => fmt.format(n));
    const nota = nueva
      ? `Carga corregida de ${texto(antes)} a ${texto(despues)} por ${u.nombre}`
      : `Carga borrada (${texto(antes)}) por ${u.nombre}`;

    const filas = await tx
      .update(otTramos)
      .set({ ...despues, nota: sql`concat_ws(' · ', nullif(${otTramos.nota}, ''), ${nota}::text)` })
      .where(
        and(
          eq(otTramos.id, tramoId),
          t.producido === null ? isNull(otTramos.producido) : eq(otTramos.producido, t.producido),
          t.scrap === null ? isNull(otTramos.scrap) : eq(otTramos.scrap, t.scrap),
        ),
      )
      .returning({ id: otTramos.id });
    if (filas.length === 0) return { error: "La carga cambió mientras tanto. Recargá la página." };

    const nuevos = totalesConCambio(e, antes, despues);
    await tx
      .update(otEtapas)
      .set({ producido: nuevos.producido, merma: nuevos.merma, unidadProducido: nuevos.unidadProducido, actualizadoEn: new Date() })
      .where(eq(otEtapas.id, t.etapaId));

    const etq = nuevos.unidadProducido ? ETIQUETA_UNIDAD[nuevos.unidadProducido] : "";
    const cambios = [
      ...(nuevos.producido !== e.producido
        ? [{ campo: `${ETIQUETA_SECTOR[t.sector]} · Producido`, antes: `${fmt.format(e.producido ?? 0)} ${etq}`, despues: `${fmt.format(nuevos.producido ?? 0)} ${etq}` }]
        : []),
      ...(nuevos.merma !== e.merma
        ? [{ campo: `${ETIQUETA_SECTOR[t.sector]} · Scrap`, antes: `${fmt.format(e.merma ?? 0)} kg`, despues: `${fmt.format(nuevos.merma ?? 0)} kg` }]
        : []),
    ];
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: t.ordenId,
      accion: "etapa",
      usuarioId: u.id,
      resumen: nueva
        ? `${ETIQUETA_SECTOR[t.sector]}: corrigió una carga de ${texto(antes)} a ${texto(despues)}`
        : `${ETIQUETA_SECTOR[t.sector]}: borró una carga (${texto(antes)})`,
      cambios,
    });
    return { ordenId: t.ordenId };
  });
  if ("error" in resultado) return { error: resultado.error };

  revalidatePath(`/ordenes/${resultado.ordenId}`);
  revalidatePath("/produccion", "layout");
  revalidatePath("/control");
  return { ok: true };
}
