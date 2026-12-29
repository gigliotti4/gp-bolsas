"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, Send, Volume2, VolumeX } from "lucide-react";
import { enviarMensaje, marcarLeido } from "@/app/chat/actions";
import {
  INTERVALO_CHAT_MS,
  MAX_TEXTO_CHAT,
  SALA_GENERAL,
  actualizarMensajes,
  cuantosEnLinea,
  estaEnLinea,
  textoPresencia,
  unirMensajes,
  type ConversacionChat,
  type MensajeChat,
  type PaginaChat,
} from "@/lib/chat";
import { ZONA_HORARIA } from "@/lib/ot/formato";
import { abrirConversacion, alternarSonidoChat, consultarResumen, pedirChat, useChat } from "./estado";

const fmtDia = new Intl.DateTimeFormat("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: ZONA_HORARIA });
const fmtHora = new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: ZONA_HORARIA });

/** Chat interno: la lista de conversaciones y la elegida. En el celular se ve una cosa o la otra. */
export function PantallaChat({ inicial, ruta }: { inicial: number | null; ruta: "/chat" | "/produccion/chat" }) {
  const { resumen, sonido } = useChat();
  const [elegida, setElegida] = useState<number | null>(inicial);
  const conversaciones = resumen?.conversaciones ?? [];
  const actual = conversaciones.find((c) => c.con === elegida);

  const elegir = (con: number | null) => {
    setElegida(con);
    window.history.replaceState(null, "", con === null ? ruta : `${ruta}?con=${con}`);
  };

  if (!resumen) return <p className="text-sm">Cargando el chat…</p>;
  return (
    <div className="grid h-[calc(100dvh-9rem)] min-h-80 overflow-hidden rounded-btn border border-line bg-background md:grid-cols-[17rem_minmax(0,1fr)]">
      <div className={`${actual ? "hidden md:flex" : "flex"} min-h-0 flex-col border-line md:border-r`}>
        <div className="flex items-center justify-between border-b border-line px-3 py-2">
          <p className="text-sm font-semibold text-strong">Conversaciones</p>
          <button
            type="button"
            onClick={alternarSonidoChat}
            title={sonido ? "Sonido del chat: activado (tocá para silenciar)" : "Sonido del chat: silenciado (tocá para activar)"}
            aria-label={sonido ? "Silenciar el sonido del chat" : "Activar el sonido del chat"}
            className="inline-flex h-9 w-9 items-center justify-center rounded-btn text-foreground/70 hover:bg-tint hover:text-strong"
          >
            {sonido ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
          </button>
        </div>
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {conversaciones.map((c) => (
            <li key={c.con}>
              <button
                type="button"
                onClick={() => elegir(c.con)}
                aria-current={c.con === elegida ? "true" : undefined}
                className={`flex w-full items-center gap-2 border-b border-line px-3 py-2.5 text-left text-sm ${c.con === elegida ? "bg-tint" : "hover:bg-surface"}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    {c.con !== SALA_GENERAL && c.activo && (
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${estaEnLinea(c.vistoEn, resumen.ahora) ? "bg-accent" : "border border-line"}`}
                        title={textoPresencia(c.vistoEn, resumen.ahora) || "Sin conexión"}
                        aria-label={estaEnLinea(c.vistoEn, resumen.ahora) ? "En línea" : "Sin conexión"}
                      />
                    )}
                    <span className="block truncate font-semibold text-strong">{c.nombre}</span>
                  </span>
                  <span className="block truncate text-xs text-foreground/70">{c.ultimo ? vistaPrevia(c, resumen.yo) : c.detalle}</span>
                </span>
                {c.sinLeer > 0 && (
                  <span className="min-w-5 rounded-full bg-danger px-1 text-center text-[0.7rem] font-bold leading-5 text-white" aria-label={`${c.sinLeer} sin leer`}>
                    {c.sinLeer > 99 ? "99+" : c.sinLeer}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
      {actual ? (
        <Conversacion
          key={actual.con}
          conversacion={actual}
          yo={resumen.yo}
          ruta={ruta}
          presencia={
            actual.con === SALA_GENERAL
              ? `${cuantosEnLinea(resumen) + 1} en línea`
              : actual.activo
                ? textoPresencia(actual.vistoEn, resumen.ahora)
                : ""
          }
          enLinea={actual.con !== SALA_GENERAL && estaEnLinea(actual.vistoEn, resumen.ahora)}
          volver={() => elegir(null)}
        />
      ) : (
        <p className="hidden items-center justify-center p-6 text-sm text-foreground/70 md:flex">Elegí una conversación para empezar.</p>
      )}
    </div>
  );
}

function vistaPrevia(c: ConversacionChat, yo: number): string {
  const m = c.ultimo;
  if (!m) return "";
  if (m.autorId === yo) return `Vos: ${m.texto}`;
  return c.con === SALA_GENERAL ? `${m.autor}: ${m.texto}` : m.texto;
}

function Conversacion({
  conversacion,
  yo,
  ruta,
  presencia,
  enLinea,
  volver,
}: {
  conversacion: ConversacionChat;
  yo: number;
  ruta: string;
  /** "En línea", "Visto hace 5 min" o, en General, cuantos estan en linea (contando a uno mismo). */
  presencia: string;
  enLinea: boolean;
  volver: () => void;
}) {
  const { con, nombre, detalle, activo } = conversacion;
  const [mensajes, setMensajes] = useState<MensajeChat[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [leidos, setLeidos] = useState<ReadonlySet<number>>(new Set());
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const alFinal = useRef(true);
  const altoPrevio = useRef<number | null>(null);
  const traerNuevos = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let vivo = true;
    let enCurso = false;
    let leido = 0;
    let lista: MensajeChat[] | null = null;
    abrirConversacion(con);
    const traer = async () => {
      if (enCurso) return;
      enCurso = true;
      try {
        const p = await pedirChat<PaginaChat>(`/api/chat/${con}`);
        if (!p || !vivo) return;
        const r = actualizarMensajes(lista, p);
        lista = r.mensajes;
        setMensajes((m) => (r.reinicio ? r.mensajes : unirMensajes(m ?? [], p.mensajes)));
        sumarLeidos(setLeidos, p.leidos);
        if (r.reinicio) setHayMas(p.hayMas);
        const ultimo = p.mensajes.at(-1)?.id ?? 0;
        if (ultimo > leido && !document.hidden) {
          await marcarLeido(con, ultimo);
          leido = ultimo;
          void consultarResumen(ruta);
        }
      } catch {
        // Sin conexion: se vuelve a intentar en la proxima vuelta.
      } finally {
        enCurso = false;
      }
    };
    traerNuevos.current = traer;
    void traer();
    const timer = setInterval(traer, INTERVALO_CHAT_MS);
    return () => {
      vivo = false;
      clearInterval(timer);
      abrirConversacion(null);
    };
  }, [con, ruta]);

  // Baja solo si ya estaba abajo; al cargar anteriores, mantiene lo que se estaba leyendo.
  useLayoutEffect(() => {
    const c = caja.current;
    if (!c) return;
    if (altoPrevio.current !== null) {
      c.scrollTop += c.scrollHeight - altoPrevio.current;
      altoPrevio.current = null;
    } else if (alFinal.current) c.scrollTop = c.scrollHeight;
  }, [mensajes]);

  const cargarAnteriores = async () => {
    const primero = mensajes?.[0];
    if (!primero) return;
    try {
      const p = await pedirChat<PaginaChat>(`/api/chat/${con}?antes=${primero.id}`);
      if (!p) return;
      altoPrevio.current = p.mensajes.length > 0 ? (caja.current?.scrollHeight ?? null) : null;
      setMensajes((m) => unirMensajes(m ?? [], p.mensajes));
      sumarLeidos(setLeidos, p.leidos);
      setHayMas(p.hayMas);
    } catch {
      setError("No se pudieron cargar los mensajes anteriores.");
    }
  };

  const enviar = async () => {
    if (enviando || !texto.trim()) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await enviarMensaje(con, texto);
      if (r.error) setError(r.error);
      else {
        setTexto("");
        alFinal.current = true;
        void traerNuevos.current();
      }
    } catch {
      setError("No se pudo enviar. Revisá la conexión y probá de nuevo.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <section className="flex min-h-0 min-w-0 flex-col" aria-label={`Conversación: ${nombre}`}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button type="button" onClick={volver} title="Volver a las conversaciones" aria-label="Volver a las conversaciones" className="inline-flex h-9 w-9 items-center justify-center rounded-btn hover:bg-tint md:hidden">
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-strong">{nombre}</p>
          <p className="truncate text-xs text-foreground/70">
            {presencia && <span className={enLinea ? "font-semibold text-brand" : undefined}>{presencia}</span>}
            {presencia && " · "}
            {detalle}
          </p>
        </div>
      </div>

      <div
        ref={caja}
        onScroll={(ev) => {
          const c = ev.currentTarget;
          alFinal.current = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
        }}
        className="min-h-0 flex-1 overflow-y-auto bg-surface p-3"
      >
        {mensajes === null && <p className="text-sm">Cargando mensajes…</p>}
        {mensajes?.length === 0 && <p className="text-center text-sm text-foreground/70">Todavía no hay mensajes.</p>}
        {hayMas && (
          <p className="mb-3 text-center">
            <button type="button" onClick={() => void cargarAnteriores()} className="text-sm font-semibold text-brand hover:underline">
              Ver mensajes anteriores
            </button>
          </p>
        )}
        <ol className="grid gap-2">
          {mensajes?.map((m, i) => {
            const fecha = new Date(m.creadoEn);
            const dia = fmtDia.format(fecha);
            const previo = mensajes[i - 1];
            const mio = m.autorId === yo;
            return (
              <li key={m.id} className="grid gap-2">
                {(!previo || fmtDia.format(new Date(previo.creadoEn)) !== dia) && <p className="text-center text-xs text-foreground/70 first-letter:uppercase">{dia}</p>}
                <div className={`max-w-[85%] rounded-btn border border-line px-3 py-2 text-sm ${mio ? "justify-self-end bg-tint" : "justify-self-start bg-background"}`}>
                  {!mio && con === SALA_GENERAL && <p className="text-xs font-semibold text-brand">{m.autor}</p>}
                  <p className="whitespace-pre-wrap text-strong [overflow-wrap:anywhere]">{m.texto}</p>
                  <p className="flex items-center justify-end gap-1 text-[0.7rem] text-foreground/70">
                    {fmtHora.format(fecha)}
                    {mio &&
                      (leidos.has(m.id) ? (
                        <CheckCheck size={15} className="text-visto" aria-label={con === SALA_GENERAL ? "Leído por todos" : "Leído"} />
                      ) : (
                        <Check size={15} aria-label="Enviado" />
                      ))}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>

      {error && <p role="alert" className="border-t border-line px-3 py-2 text-sm text-danger">{error}</p>}
      {activo ? (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void enviar();
          }}
          className="flex items-end gap-2 border-t border-line p-3"
        >
          <textarea
            value={texto}
            onChange={(ev) => setTexto(ev.target.value)}
            onKeyDown={(ev) => {
              if (ev.key === "Enter" && !ev.shiftKey && !ev.nativeEvent.isComposing) {
                ev.preventDefault();
                void enviar();
              }
            }}
            rows={2}
            maxLength={MAX_TEXTO_CHAT}
            aria-label={`Mensaje para ${nombre}`}
            placeholder="Escribí un mensaje…"
            className="input min-w-0 flex-1 resize-none"
          />
          <button type="submit" disabled={enviando || !texto.trim()} className="btn btn-primary">
            <Send size={16} aria-hidden="true" /> Enviar
          </button>
        </form>
      ) : (
        <p className="border-t border-line p-3 text-sm text-foreground/70">Este usuario está dado de baja: no puede recibir mensajes.</p>
      )}
    </section>
  );
}

/** Agrega los vistos nuevos sin rehacer el conjunto si no cambio (un leido no vuelve atras). */
function sumarLeidos(set: (f: (prev: ReadonlySet<number>) => ReadonlySet<number>) => void, nuevos: number[]) {
  set((prev) => (nuevos.every((id) => prev.has(id)) ? prev : new Set([...prev, ...nuevos])));
}
