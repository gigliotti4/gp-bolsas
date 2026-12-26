import type Anthropic from "@anthropic-ai/sdk";
import { separarBotones, type MotivoFin, type SalidaAsistente } from "./asistente-web";

/**
 * Estado de una respuesta del asistente (un "turno"), armado solo con los eventos
 * de la sesion de Managed Agents, como el "Reference: Custom Tool Loop" del SDK:
 * se puede reconstruir desde el historial si el stream se corta. Puro: lo usa
 * asistente-sesion.ts, que es el que habla con Anthropic y corre las herramientas.
 *
 * - Los eventos se cuentan una vez (por id), solo cuando ya estan procesados.
 * - Lo que el agente dice antes de lo que mandamos en este turno no se muestra.
 * - Un llamado a una herramienta se corre si su permiso es `allow` (o si el visitante
 *   lo confirmo y el servidor devolvio esa confirmacion); uno `ask` espera al visitante.
 * - El turno termina en un idle que no pide nada, o en uno que solo espera que el
 *   visitante confirme un resumen que ya se le mostro.
 */

export type EventoSesion =
  | Anthropic.Beta.Sessions.BetaManagedAgentsStreamSessionEvents
  | Anthropic.Beta.Sessions.BetaManagedAgentsSessionEvent;

export type Llamada = { evento: string; nombre: string; entrada: Record<string, unknown> };

export type Paso = { tipo: "ejecutar"; llamada: Llamada } | { tipo: "confirmar"; llamada: Llamada };

type Decision = "allow" | "deny" | "closed";

export class TurnoAsistente {
  private vistos = new Set<string>();
  private llamadas = new Map<string, Llamada>();
  private permisos = new Map<string, string | null | undefined>();
  private decisiones = new Map<string, Decision>();
  /** Llamados `ask` que ya resolvimos (rechazo o confirmacion en camino): no se vuelven a ofrecer. */
  private decididos = new Set<string>();
  /** Llamados `ask` cuyo resumen ya vio el visitante. */
  private tarjetas = new Set<string>();
  /** Mensajes del agente ya mostrados: sobreviven a la reconstruccion. */
  private emitidos = new Set<string>();
  private previas = new Set<string>();
  /** Texto de cada vista previa y cuanto ya se mostro: desde el primer "[" (los botones) no se muestra. */
  private parciales = new Map<string, { texto: string; mostrado: number }>();
  private enTurno = false;
  private inicio: string | null = null;
  private finFijo: MotivoFin | null = null;
  /** Llamados que lista el ultimo idle `requires_action` del turno. */
  private espera: string[] | null = null;
  /** Estado de la sesion segun el ultimo evento de estado. */
  estado: "running" | "idle" | "terminated" | null = null;
  /** Lo que dijo el agente en este turno, en orden. */
  readonly mensajes: string[] = [];

  /** Antes de releer el historial (al conectar o al reconectar). */
  reconstruir() {
    this.vistos.clear();
    this.llamadas.clear();
    this.permisos.clear();
    this.decisiones.clear();
    this.enTurno = false;
    this.finFijo = null;
    this.espera = null;
  }

  /** Lo que llegue desde ahora es de este turno (se llama justo antes de mandar). */
  abrir() {
    this.enTurno = true;
    this.finFijo = null;
    this.espera = null;
  }

  /** Id del evento que mandamos para empezar el turno: al releer el historial, el turno arranca ahi. */
  marcarInicio(id: string | null) {
    this.inicio = id;
  }

  /** Un llamado `ask` que ya no hay que ofrecer al visitante (lo rechazamos o lo confirmo). */
  decidir(evento: string) {
    this.decididos.add(evento);
  }

  /** El visitante ya ve el resumen de este llamado. */
  mostrarTarjeta(evento: string) {
    this.tarjetas.add(evento);
  }

  get fin(): MotivoFin | null {
    if (this.finFijo) return this.finFijo;
    if (this.espera && this.espera.length > 0 && this.espera.every((id) => this.esperaAlVisitante(id) && this.tarjetas.has(id))) {
      return "confirmar";
    }
    return null;
  }

  /** Llamados `ask` sin resolver: esperan que el visitante confirme o corrija. */
  esperanAlVisitante(): string[] {
    return [...this.llamadas.keys()].filter((id) => this.esperaAlVisitante(id));
  }

  private esperaAlVisitante(id: string): boolean {
    return this.permisos.get(id) === "ask" && !this.decisiones.has(id) && !this.decididos.has(id);
  }

  /** Lo que hay que hacer ahora con los llamados abiertos. */
  pasos(): Paso[] {
    const pasos: Paso[] = [];
    for (const [id, llamada] of this.llamadas) {
      const estado = this.decisiones.get(id) ?? this.permisos.get(id);
      if (estado === "allow") pasos.push({ tipo: "ejecutar", llamada });
      else if (estado === "ask" && !this.decididos.has(id)) pasos.push({ tipo: "confirmar", llamada });
    }
    return pasos;
  }

  /** Registra un evento y devuelve lo que hay que mandarle al navegador. */
  registrar(ev: EventoSesion): SalidaAsistente[] {
    if (ev.type === "event_start") {
      if (!this.enTurno || ev.event.type !== "agent.message") return [];
      this.previas.add(ev.event.id);
      return [{ t: "inicio", id: ev.event.id }];
    }
    if (ev.type === "event_delta") {
      const c = ev.delta.content;
      if (!this.previas.has(ev.event_id) || c.type !== "text" || !c.text) return [];
      const p = this.parciales.get(ev.event_id) ?? { texto: "", mostrado: 0 };
      p.texto += c.text;
      this.parciales.set(ev.event_id, p);
      const corte = p.texto.indexOf("[");
      const hasta = corte >= 0 ? corte : p.texto.length;
      if (hasta <= p.mostrado) return [];
      const v = p.texto.slice(p.mostrado, hasta);
      p.mostrado = hasta;
      return [{ t: "delta", id: ev.event_id, v }];
    }

    const procesado = (ev as { processed_at?: string | null }).processed_at;
    if (this.vistos.has(ev.id)) return [];
    if (procesado) this.vistos.add(ev.id);
    // Una confirmacion en cola todavia la puede descartar el servidor.
    else if (ev.type === "user.tool_confirmation") return [];
    if (!this.enTurno && this.inicio !== null && ev.id === this.inicio) this.enTurno = true;

    switch (ev.type) {
      case "agent.custom_tool_use":
        this.llamadas.set(ev.id, { evento: ev.id, nombre: ev.name, entrada: ev.input });
        this.permisos.set(ev.id, ev.evaluated_permission);
        return [];
      case "user.tool_confirmation":
        if (!this.decisiones.has(ev.tool_use_id)) this.decisiones.set(ev.tool_use_id, ev.result);
        return [];
      case "user.custom_tool_result":
        this.decisiones.set(ev.custom_tool_use_id, "closed");
        return [];
      case "agent.message": {
        if (!this.enTurno || this.emitidos.has(ev.id)) return [];
        this.emitidos.add(ev.id);
        this.previas.delete(ev.id);
        this.parciales.delete(ev.id);
        const { texto, opciones, otra } = separarBotones(
          ev.content
            .map((b) => (b.type === "text" ? b.text : ""))
            .join("")
            .trim(),
        );
        const salidas: SalidaAsistente[] = [{ t: "mensaje", id: ev.id, v: texto }];
        if (texto) this.mensajes.push(texto);
        if (opciones) salidas.push(otra ? { t: "opciones", v: opciones, otra } : { t: "opciones", v: opciones });
        return salidas;
      }
      case "span.model_request_end":
        // Una vista previa que no tuvo su mensaje (error o interrupcion) se descarta.
        if (this.previas.size === 0) return [];
        this.previas.clear();
        this.parciales.clear();
        return [{ t: "cerrar" }];
      case "session.status_running":
      case "session.status_rescheduled":
        this.estado = "running";
        if (this.enTurno) this.espera = null;
        return [];
      case "session.status_idle": {
        this.estado = "idle";
        if (!this.enTurno) return [];
        const r = ev.stop_reason;
        if (ev.stop_details?.type === "refusal" || r.type === "refusal") this.finFijo = "rechazo";
        else if (r.type === "requires_action") this.espera = r.event_ids;
        else if (r.type === "budget_reached") this.finFijo = "presupuesto";
        else if (r.type === "retries_exhausted") this.finFijo = "error";
        else this.finFijo = "fin";
        return [];
      }
      case "session.status_terminated":
      case "session.deleted":
        this.estado = "terminated";
        this.finFijo = "terminada";
        return [];
      default:
        return [];
    }
  }
}
