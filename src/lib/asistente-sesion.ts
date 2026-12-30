import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { setTimeout as esperar } from "node:timers/promises";
import { TurnoAsistente, type EventoSesion, type Llamada } from "./asistente-turno";
import {
  DEMORA_MAXIMA_MS,
  HERRAMIENTA_COTIZAR,
  HERRAMIENTA_MINIMO,
  HERRAMIENTA_PEDIDO,
  PRESUPUESTO_CHARLA_CENTAVOS,
  motivoRechazoPedido,
  type MotivoFin,
  type ResumenConfirmacion,
  type SalidaAsistente,
} from "./asistente-web";

/**
 * Sesion del asistente en Claude Managed Agents (beta): Anthropic corre el agente y
 * este servidor contesta sus dos herramientas. Un turno = un mensaje del visitante
 * (o su respuesta a un resumen de pedido) hasta que el agente termina de contestar.
 * Configuracion: ASISTENTE_WEB_ACTIVO=1, ASISTENTE_AGENTE_ID, ASISTENTE_ENTORNO_ID y
 * ANTHROPIC_API_KEY (los ids salen de claude-lock.json despues de `ant apply`).
 */

let cliente: Anthropic | undefined;
function sesiones() {
  cliente ??= new Anthropic({ maxRetries: 4, timeout: 60_000 });
  return cliente.beta.sessions;
}

export function asistenteDisponible(): boolean {
  const e = process.env;
  return (
    e.ASISTENTE_WEB_ACTIVO === "1" &&
    !!e.ASISTENTE_AGENTE_ID &&
    !!e.ASISTENTE_ENTORNO_ID &&
    !!(e.ANTHROPIC_API_KEY || e.ANTHROPIC_AUTH_TOKEN)
  );
}

/** Abre la sesion de una charla, con tope de gasto y herramientas asincronicas. */
export async function crearSesion(conversacionId: number): Promise<string> {
  const base = {
    agent: process.env.ASISTENTE_AGENTE_ID ?? "",
    environment_id: process.env.ASISTENTE_ENTORNO_ID ?? "",
    title: `Web #${conversacionId}`,
    metadata: { conversacion: String(conversacionId) },
    budget: { type: "limit" as const, max_list_cost: { amount: String(PRESUPUESTO_CHARLA_CENTAVOS), currency: "USD" as const } },
  };
  try {
    return (await sesiones().create({ ...base, async_tools: { type: "enabled" } })).id;
  } catch (e) {
    if (!(e instanceof Anthropic.APIError) || e.status !== 400 || !JSON.stringify(e.error ?? "").includes("async_tools_unsupported")) {
      throw e;
    }
    console.warn("asistente-web: el modelo no admite herramientas asincronicas; la sesion va sin ellas");
    return (await sesiones().create(base)).id;
  }
}

export type AccionTurno = { tipo: "mensaje"; texto: string } | { tipo: "confirmar"; evento: string; aceptar: boolean };

export type Herramientas = {
  /** Corre un llamado permitido y devuelve el texto para el agente. */
  ejecutar(llamada: Llamada): Promise<{ texto: string; error?: boolean; salida?: SalidaAsistente }>;
  /** Para un llamado que pide confirmacion: el resumen que ve el visitante, o por que se rechaza. */
  preparar(llamada: Llamada): Promise<{ resumen: ResumenConfirmacion } | { rechazo: string }>;
};

export type ResultadoTurno = { fin: MotivoFin; mensajes: string[]; error?: string };

type EventoEnviado = Anthropic.Beta.Sessions.BetaManagedAgentsEventParams;

const ESPERA_OCUPADA_MS = 20_000;

/**
 * Corre un turno y va mandando al navegador lo que dice el agente (`emitir`).
 * No depende de que el navegador siga conectado: si se va, el turno igual termina
 * (y las herramientas se contestan), y lo dicho queda en el resultado.
 */
export async function correrTurno(opts: {
  sesionId: string;
  accion: AccionTurno;
  herramientas: Herramientas;
  emitir: (s: SalidaAsistente) => void;
}): Promise<ResultadoTurno> {
  const { sesionId, accion, herramientas, emitir } = opts;
  const s = sesiones();
  const turno = new TurnoAsistente();
  const iniciados = new Set<string>();
  const tareas = new Set<Promise<void>>();
  const plazo = new AbortController();
  const reloj = setTimeout(() => plazo.abort(), DEMORA_MAXIMA_MS);
  let enviado = false;
  let stream: Awaited<ReturnType<typeof s.events.stream>> | null = null;

  const enviar = async (eventos: EventoEnviado[]) => {
    const r = await s.events.send(sesionId, { events: eventos });
    return r.data?.[0]?.id ?? null;
  };

  const abrirStream = () => s.events.stream(sesionId, { event_deltas: ["agent.message"] }, { signal: plazo.signal });

  /** Si ya termino (p. ej. el resumen se mostro despues del idle), corta el stream para salir. */
  const verFin = () => {
    if (turno.fin) stream?.controller.abort();
  };

  const tarea = (p: Promise<void>) => {
    const t = p
      .catch((e) => console.error("asistente-web: herramienta", e))
      .finally(() => {
        tareas.delete(t);
        verFin();
      });
    tareas.add(t);
  };

  const ejecutar = async (ll: Llamada) => {
    if (ll.nombre === HERRAMIENTA_COTIZAR) emitir({ t: "estado", v: "Calculando el precio…" });
    else if (ll.nombre === HERRAMIENTA_MINIMO) emitir({ t: "estado", v: "Calculando el mínimo…" });
    else if (ll.nombre === HERRAMIENTA_PEDIDO) emitir({ t: "estado", v: "Enviando el pedido…" });
    let r: Awaited<ReturnType<Herramientas["ejecutar"]>>;
    try {
      r = await herramientas.ejecutar(ll);
    } catch (e) {
      console.error("asistente-web: fallo", ll.nombre, e);
      r = { texto: "No se pudo completar por un error interno. Pedile al visitante que escriba por WhatsApp.", error: true };
    }
    if (r.salida) emitir(r.salida);
    await enviar([
      {
        type: "user.custom_tool_result",
        custom_tool_use_id: ll.evento,
        content: [{ type: "text", text: r.texto || "(sin resultado)" }],
        is_error: !!r.error,
      },
    ]);
  };

  const pedirConfirmacion = async (ll: Llamada) => {
    const p = await herramientas.preparar(ll);
    if ("rechazo" in p) {
      turno.decidir(ll.evento);
      await enviar([{ type: "user.tool_confirmation", tool_use_id: ll.evento, result: "deny", deny_message: p.rechazo }]);
      return;
    }
    turno.mostrarTarjeta(ll.evento);
    emitir({ t: "confirmar", evento: ll.evento, resumen: p.resumen });
  };

  /** Arranca lo que haga falta con los llamados abiertos (cada uno una sola vez). */
  const avanzar = () => {
    for (const paso of turno.pasos()) {
      const id = paso.llamada.evento;
      if (iniciados.has(id)) continue;
      // Un resumen pendiente de antes de este turno lo resuelve la accion del visitante.
      if (paso.tipo === "confirmar" && !enviado) continue;
      iniciados.add(id);
      tarea(paso.tipo === "ejecutar" ? ejecutar(paso.llamada) : pedirConfirmacion(paso.llamada));
    }
  };

  let releyendo = false;
  const procesar = (ev: EventoSesion) => {
    if (ev.type === "session.error") console.error("asistente-web: error de sesion", JSON.stringify(ev).slice(0, 500));
    for (const salida of turno.registrar(ev)) emitir(salida);
    if (!releyendo) avanzar();
  };

  /**
   * Relee el historial entero: sirve al conectar y despues de un corte. Lo pendiente se
   * arranca recien al final: un llamado viejo aparece antes que su resultado, y si se
   * arrancara al leerlo se volveria a correr una herramienta ya contestada.
   */
  const releer = async () => {
    turno.reconstruir();
    releyendo = true;
    try {
      for await (const ev of s.events.list(sesionId)) procesar(ev);
    } finally {
      releyendo = false;
    }
    avanzar();
  };

  try {
    stream = await abrirStream();
    await releer();
    const sesion = await s.retrieve(sesionId);
    if (sesion.status === "terminated") return { fin: "terminada", mensajes: [] };
    turno.estado = sesion.status === "idle" ? "idle" : "running";

    // Si quedo trabajando (un turno anterior cortado), se espera a que pare antes de mandar.
    if (turno.estado !== "idle") {
      const hasta = Date.now() + ESPERA_OCUPADA_MS;
      const corte = setTimeout(() => stream?.controller.abort(), ESPERA_OCUPADA_MS);
      try {
        for await (const ev of stream) {
          procesar(ev);
          if (turno.estado !== "running" || Date.now() > hasta) break;
        }
      } catch {
        // corte por espera: se sigue abajo
      } finally {
        clearTimeout(corte);
      }
      // (TS cree que sigue en "running": lo cambian los eventos.)
      const estado = turno.estado as TurnoAsistente["estado"];
      if (estado === "terminated") return { fin: "terminada", mensajes: [] };
      if (estado !== "idle") return { fin: "error", mensajes: [], error: "El asistente sigue con la respuesta anterior. Probá en un momento." };
      stream.controller.abort();
      stream = await abrirStream();
    }

    // Lo que manda el visitante. Un resumen sin confirmar se rechaza: si escribio algo,
    // va como motivo del rechazo, asi el agente le responde en una sola vuelta.
    const pendientes = turno.esperanAlVisitante();
    let eventos: EventoEnviado[];
    if (accion.tipo === "mensaje") {
      eventos =
        pendientes.length > 0
          ? pendientes.map((id, i) => ({
              type: "user.tool_confirmation" as const,
              tool_use_id: id,
              result: "deny" as const,
              deny_message: i === 0 ? motivoRechazoPedido(accion.texto) : "Se reemplazó por otro resumen.",
            }))
          : [{ type: "user.message", content: [{ type: "text", text: accion.texto }] }];
    } else {
      if (!pendientes.includes(accion.evento)) {
        return { fin: "error", mensajes: [], error: "Ese resumen ya no está esperando confirmación." };
      }
      const otros = pendientes.filter((id) => id !== accion.evento);
      eventos = [
        accion.aceptar
          ? { type: "user.tool_confirmation", tool_use_id: accion.evento, result: "allow" }
          : { type: "user.tool_confirmation", tool_use_id: accion.evento, result: "deny", deny_message: motivoRechazoPedido() },
        ...otros.map((id) => ({
          type: "user.tool_confirmation" as const,
          tool_use_id: id,
          result: "deny" as const,
          deny_message: "Se reemplazó por otro resumen.",
        })),
      ];
    }
    for (const id of pendientes) turno.decidir(id);
    turno.abrir();
    enviado = true;
    turno.marcarInicio(await enviar(eventos));

    // Lo que contesta el agente, hasta que termina. Si el stream se corta, se reconecta
    // y se relee el historial (los mensajes ya mostrados no se repiten).
    while (!turno.fin && !plazo.signal.aborted) {
      try {
        for await (const ev of stream) {
          procesar(ev);
          if (turno.fin) break;
        }
      } catch (e) {
        if (plazo.signal.aborted || turno.fin) break;
        console.warn("asistente-web: se corto el stream, reconecto", e instanceof Error ? e.message : e);
      }
      if (turno.fin || plazo.signal.aborted) break;
      stream.controller.abort();
      try {
        await esperar(1000, undefined, { signal: plazo.signal });
        stream = await abrirStream();
        await releer();
      } catch (e) {
        if (plazo.signal.aborted) break;
        throw e;
      }
    }

    // Que salgan los resultados que estan en camino antes de cerrar.
    while (tareas.size > 0 && !plazo.signal.aborted) await Promise.race(tareas);
    if (!turno.fin) {
      await s.events.send(sesionId, { events: [{ type: "user.interrupt" }] }).catch(() => undefined);
      return { fin: "demora", mensajes: turno.mensajes };
    }
    return { fin: turno.fin, mensajes: turno.mensajes };
  } finally {
    clearTimeout(reloj);
    stream?.controller.abort();
  }
}
