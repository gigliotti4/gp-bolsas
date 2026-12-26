import { describe, expect, it } from "vitest";
import { TurnoAsistente, type EventoSesion } from "./asistente-turno";

const t = "2026-12-25T12:00:00Z";
const ev = (e: Record<string, unknown>) => ({ processed_at: t, ...e }) as unknown as EventoSesion;
const mensaje = (id: string, texto: string) => ev({ id, type: "agent.message", content: [{ type: "text", text: texto }] });
const idle = (id: string, tipo = "end_turn", extra: Record<string, unknown> = {}) =>
  ev({ id, type: "session.status_idle", stop_reason: { type: tipo, ...extra }, stop_details: null });
const llamada = (id: string, nombre: string, permiso: string) =>
  ev({ id, type: "agent.custom_tool_use", name: nombre, input: { producto: "bolsas-tipo-camiseta" }, evaluated_permission: permiso });

/** Turno abierto como lo hace asistente-sesion: abrir, mandar, marcar el inicio. */
function turnoAbierto() {
  const turno = new TurnoAsistente();
  turno.abrir();
  turno.marcarInicio("sevt_u1");
  turno.registrar(ev({ id: "sevt_u1", type: "user.message", content: [] }));
  return turno;
}

describe("TurnoAsistente", () => {
  it("muestra la vista previa y despues el mensaje, y termina en end_turn", () => {
    const turno = turnoAbierto();
    expect(turno.registrar(ev({ id: "sevt_r", type: "session.status_running" }))).toEqual([]);
    expect(turno.registrar({ type: "event_start", event: { type: "agent.message", id: "sevt_m1" } } as unknown as EventoSesion)).toEqual([
      { t: "inicio", id: "sevt_m1" },
    ]);
    expect(
      turno.registrar({ type: "event_delta", event_id: "sevt_m1", delta: { type: "content_delta", content: { type: "text", text: "Ho" } } } as unknown as EventoSesion),
    ).toEqual([{ t: "delta", id: "sevt_m1", v: "Ho" }]);
    expect(turno.registrar(mensaje("sevt_m1", "Hola, ¿qué bolsa buscás?"))).toEqual([{ t: "mensaje", id: "sevt_m1", v: "Hola, ¿qué bolsa buscás?" }]);
    expect(turno.registrar(ev({ id: "sevt_s", type: "span.model_request_end" }))).toEqual([]);
    expect(turno.fin).toBeNull();
    turno.registrar(idle("sevt_i"));
    expect(turno.fin).toBe("fin");
    expect(turno.mensajes).toEqual(["Hola, ¿qué bolsa buscás?"]);
  });

  it("los botones no se ven en la vista previa y salen aparte con el mensaje", () => {
    const turno = turnoAbierto();
    turno.registrar({ type: "event_start", event: { type: "agent.message", id: "sevt_m1" } } as unknown as EventoSesion);
    const delta = (text: string) =>
      turno.registrar({ type: "event_delta", event_id: "sevt_m1", delta: { type: "content_delta", content: { type: "text", text } } } as unknown as EventoSesion);
    expect(delta("¿Qué medida?\n[bot")).toEqual([{ t: "delta", id: "sevt_m1", v: "¿Qué medida?\n" }]);
    expect(delta("ones: 33x40 cm | 40x50 cm]")).toEqual([]);
    expect(turno.registrar(mensaje("sevt_m1", "¿Qué medida?\n[botones: 33x40 cm | 40x50 cm | otra: Otra medida]"))).toEqual([
      { t: "mensaje", id: "sevt_m1", v: "¿Qué medida?" },
      { t: "opciones", v: ["33x40 cm", "40x50 cm"], otra: "Otra medida" },
    ]);
    expect(turno.mensajes).toEqual(["¿Qué medida?"]);
  });

  it("una vista previa sin mensaje se cierra al terminar el pedido al modelo", () => {
    const turno = turnoAbierto();
    turno.registrar({ type: "event_start", event: { type: "agent.message", id: "sevt_m1" } } as unknown as EventoSesion);
    expect(turno.registrar(ev({ id: "sevt_s", type: "span.model_request_end" }))).toEqual([{ t: "cerrar" }]);
  });

  it("no repite un evento ni cuenta lo de antes del turno", () => {
    const turno = new TurnoAsistente();
    expect(turno.registrar(mensaje("sevt_viejo", "De la charla anterior"))).toEqual([]);
    turno.registrar(idle("sevt_i0"));
    expect(turno.fin).toBeNull();
    turno.abrir();
    turno.marcarInicio("sevt_u1");
    expect(turno.registrar(mensaje("sevt_m1", "Nuevo"))).toHaveLength(1);
    expect(turno.registrar(mensaje("sevt_m1", "Nuevo"))).toEqual([]);
    expect(turno.mensajes).toEqual(["Nuevo"]);
  });

  it("al reconectar relee el historial desde lo que mandamos, sin repetir lo ya mostrado", () => {
    const turno = turnoAbierto();
    turno.registrar(mensaje("sevt_m1", "Primero"));
    turno.reconstruir();
    const historial = [mensaje("sevt_viejo", "Viejo"), idle("sevt_i0"), ev({ id: "sevt_u1", type: "user.message", content: [] }), mensaje("sevt_m1", "Primero"), mensaje("sevt_m2", "Segundo")];
    const salidas = historial.flatMap((e) => turno.registrar(e));
    expect(salidas).toEqual([{ t: "mensaje", id: "sevt_m2", v: "Segundo" }]);
    expect(turno.fin).toBeNull();
    turno.registrar(idle("sevt_i1"));
    expect(turno.fin).toBe("fin");
    expect(turno.mensajes).toEqual(["Primero", "Segundo"]);
  });

  it("corre la herramienta permitida hasta que tiene resultado", () => {
    const turno = turnoAbierto();
    turno.registrar(llamada("sevt_c1", "cotizar", "allow"));
    expect(turno.pasos()).toEqual([{ tipo: "ejecutar", llamada: { evento: "sevt_c1", nombre: "cotizar", entrada: { producto: "bolsas-tipo-camiseta" } } }]);
    turno.registrar(idle("sevt_i1", "requires_action", { event_ids: ["sevt_c1"] }));
    expect(turno.fin).toBeNull();
    turno.registrar(ev({ id: "sevt_r1", type: "user.custom_tool_result", custom_tool_use_id: "sevt_c1" }));
    expect(turno.pasos()).toEqual([]);
  });

  it("un llamado que pide permiso espera al visitante y el turno termina al mostrarle el resumen", () => {
    const turno = turnoAbierto();
    turno.registrar(llamada("sevt_p1", "dejar_pedido", "ask"));
    expect(turno.pasos().map((p) => p.tipo)).toEqual(["confirmar"]);
    // El idle puede llegar antes de que el resumen este listo.
    turno.registrar(idle("sevt_i1", "requires_action", { event_ids: ["sevt_p1"] }));
    expect(turno.fin).toBeNull();
    turno.mostrarTarjeta("sevt_p1");
    expect(turno.fin).toBe("confirmar");
    expect(turno.esperanAlVisitante()).toEqual(["sevt_p1"]);
  });

  it("si rechazamos el llamado no se espera al visitante", () => {
    const turno = turnoAbierto();
    turno.registrar(llamada("sevt_p1", "dejar_pedido", "ask"));
    turno.decidir("sevt_p1");
    turno.registrar(idle("sevt_i1", "requires_action", { event_ids: ["sevt_p1"] }));
    expect(turno.fin).toBeNull();
    expect(turno.pasos()).toEqual([]);
  });

  it("la confirmacion del visitante cuenta cuando el servidor la procesa", () => {
    const turno = new TurnoAsistente();
    turno.registrar(llamada("sevt_p1", "dejar_pedido", "ask"));
    expect(turno.esperanAlVisitante()).toEqual(["sevt_p1"]);
    turno.decidir("sevt_p1");
    turno.abrir();
    turno.marcarInicio("sevt_conf");
    expect(turno.pasos()).toEqual([]);
    turno.registrar({ id: "sevt_conf", type: "user.tool_confirmation", tool_use_id: "sevt_p1", result: "allow", processed_at: null } as unknown as EventoSesion);
    expect(turno.pasos()).toEqual([]);
    turno.registrar(ev({ id: "sevt_conf", type: "user.tool_confirmation", tool_use_id: "sevt_p1", result: "allow" }));
    expect(turno.pasos().map((p) => [p.tipo, p.llamada.evento])).toEqual([["ejecutar", "sevt_p1"]]);
  });

  it("corta por tope de gasto, por rechazo o si la sesion termino", () => {
    const a = turnoAbierto();
    a.registrar(idle("sevt_i", "budget_reached"));
    expect(a.fin).toBe("presupuesto");
    const b = turnoAbierto();
    b.registrar(ev({ id: "sevt_i", type: "session.status_idle", stop_reason: { type: "end_turn" }, stop_details: { type: "refusal" } }));
    expect(b.fin).toBe("rechazo");
    const c = new TurnoAsistente();
    c.registrar(ev({ id: "sevt_x", type: "session.status_terminated" }));
    expect(c.fin).toBe("terminada");
    expect(c.estado).toBe("terminated");
  });
});
