"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Check, CheckCheck, FileText, Mic, Paperclip, Send, Smile, SmilePlus, Volume2, VolumeX, X } from "lucide-react";
import { avisarEscribiendo, enviarArchivo, enviarMensaje, marcarLeido, reaccionar } from "@/app/chat/actions";
import { ARCHIVO_OT_ACCEPT } from "@/lib/archivo-ot";
import {
  AVISO_ESCRIBIENDO_MS,
  EMOJIS_CHAT,
  INTERVALO_CHAT_MS,
  MAX_SEGUNDOS_VOZ,
  REACCIONES_CHAT,
  MAX_TEXTO_CHAT,
  SALA_GENERAL,
  actualizarMensajes,
  agruparReacciones,
  conReacciones,
  cuantosEnLinea,
  duracionLegible,
  esNotaDeVoz,
  estaEnLinea,
  formatoGrabacion,
  tamanoLegible,
  textoDeMensaje,
  textoEscribiendo,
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

/**
 * Chat interno: la lista de conversaciones y la elegida. Si no hay lugar (celular o la ventana
 * flotante, medido con container queries) se ve una cosa o la otra. `flotante`: va en la
 * ventana del globo (`ChatFlotante`): ocupa todo su alto y no cambia la direccion de la pagina.
 */
export function PantallaChat({
  inicial,
  ruta,
  flotante = false,
  alElegir,
}: {
  inicial: number | null;
  ruta: "/chat" | "/produccion/chat";
  flotante?: boolean;
  /** Avisa la conversacion elegida (la ventana flotante la recuerda al cambiar de pagina). */
  alElegir?: (con: number | null) => void;
}) {
  const { resumen, sonido } = useChat();
  const [elegida, setElegida] = useState<number | null>(inicial);
  const conversaciones = resumen?.conversaciones ?? [];
  const actual = conversaciones.find((c) => c.con === elegida);

  const elegir = (con: number | null) => {
    setElegida(con);
    alElegir?.(con);
    if (!flotante) window.history.replaceState(null, "", con === null ? ruta : `${ruta}?con=${con}`);
  };

  if (!resumen) return <p className="p-3 text-sm">Cargando el chat…</p>;
  return (
    <div className={`@container ${flotante ? "h-full" : ""}`} data-pantalla-chat={flotante ? undefined : ""}>
    <div
      className={`grid min-h-80 overflow-hidden bg-background @3xl:grid-cols-[17rem_minmax(0,1fr)] ${
        flotante ? "h-full" : "h-[calc(100dvh-9rem)] rounded-btn border border-line"
      }`}
    >
      <div className={`${actual ? "hidden @3xl:flex" : "flex"} min-h-0 flex-col border-line @3xl:border-r`}>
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
        <p className="hidden items-center justify-center p-6 text-sm text-foreground/70 @3xl:flex">Elegí una conversación para empezar.</p>
      )}
    </div>
    </div>
  );
}

function vistaPrevia(c: ConversacionChat, yo: number): string {
  const m = c.ultimo;
  if (!m) return "";
  const texto = textoDeMensaje(m);
  if (m.autorId === yo) return `Vos: ${texto}`;
  return c.con === SALA_GENERAL ? `${m.autor}: ${texto}` : texto;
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
  const [escriben, setEscriben] = useState<string[]>([]);
  const [emojis, setEmojis] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const archivoInput = useRef<HTMLInputElement>(null);
  const ultimoAviso = useRef(-Infinity);
  /** Segundos de la nota de voz que se esta grabando; null si no se graba. */
  const [grabando, setGrabando] = useState<number | null>(null);
  const grabadora = useRef<{ recorder: MediaRecorder; cancelada: boolean } | null>(null);
  /** Mensaje al que se le esta eligiendo una reaccion. */
  const [reaccionando, setReaccionando] = useState<number | null>(null);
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
        setEscriben((e) => (e.join("|") === p.escribiendo.join("|") ? e : p.escribiendo));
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

  const enviarAdjunto = async (archivo: File, voz = false) => {
    if (enviando) return;
    setEnviando(true);
    setError(null);
    try {
      const datos = new FormData();
      datos.set("con", String(con));
      datos.set("archivo", archivo);
      if (voz) datos.set("voz", "1");
      else datos.set("texto", texto);
      const r = await enviarArchivo(datos);
      if (r.error) setError(r.error);
      else {
        if (!voz) setTexto("");
        alFinal.current = true;
        void traerNuevos.current();
      }
    } catch {
      setError("No se pudo mandar el archivo (hasta 4 MB). Revisá la conexión y probá de nuevo.");
    } finally {
      setEnviando(false);
      if (archivoInput.current) archivoInput.current.value = "";
    }
  };

  /** Pone la reaccion; tocar la misma que ya tenia la saca. */
  const reaccionarA = async (m: MensajeChat, emoji: string) => {
    setReaccionando(null);
    const actual = m.reacciones.find((r) => r.usuarioId === yo)?.emoji;
    try {
      const r = await reaccionar(m.id, actual === emoji ? null : emoji);
      if (r.error) setError(r.error);
      else if (r.reacciones) {
        const nuevas = r.reacciones;
        setMensajes((ms) => (ms ? conReacciones(ms, m.id, nuevas) : ms));
      }
    } catch {
      setError("No se pudo guardar la reacción. Revisá la conexión.");
    }
  };

  // El selector de reacciones se cierra al tocar afuera o con Escape.
  useEffect(() => {
    if (reaccionando === null) return;
    const afuera = (ev: PointerEvent) => {
      if (!(ev.target instanceof Element) || !ev.target.closest("[data-reacciones]")) setReaccionando(null);
    };
    const escape = (ev: KeyboardEvent) => ev.key === "Escape" && setReaccionando(null);
    document.addEventListener("pointerdown", afuera);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", afuera);
      document.removeEventListener("keydown", escape);
    };
  }, [reaccionando]);

  /** Graba con el microfono; al terminar (`detenerGrabacion`) la manda, salvo que se cancele. */
  const grabar = async () => {
    if (grabando !== null || enviando) return;
    setError(null);
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setError("Este navegador no puede grabar audio.");
      return;
    }
    let microfono: MediaStream;
    try {
      microfono = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError("No se pudo usar el micrófono. Revisá que el navegador tenga permiso para usarlo.");
      return;
    }
    const tipo = formatoGrabacion((t) => MediaRecorder.isTypeSupported(t));
    const recorder = new MediaRecorder(microfono, tipo ? { mimeType: tipo, audioBitsPerSecond: 32_000 } : undefined);
    const partes: Blob[] = [];
    const estado = { recorder, cancelada: false };
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) partes.push(ev.data);
    };
    recorder.onstop = () => {
      microfono.getTracks().forEach((t) => t.stop());
      if (grabadora.current === estado) grabadora.current = null;
      setGrabando(null);
      if (estado.cancelada || partes.length === 0) return;
      const mime = recorder.mimeType || partes[0].type || "audio/webm";
      void enviarAdjunto(new File(partes, "nota-de-voz", { type: mime }), true);
    };
    grabadora.current = estado;
    recorder.start();
    setGrabando(0);
  };

  const detenerGrabacion = (cancelar: boolean) => {
    const g = grabadora.current;
    if (!g) return;
    g.cancelada = cancelar;
    if (g.recorder.state !== "inactive") g.recorder.stop();
  };

  // Cronometro de la grabacion y tope de duracion.
  const estaGrabando = grabando !== null;
  useEffect(() => {
    if (!estaGrabando) return;
    const t = setInterval(() => setGrabando((s) => (s === null ? s : s + 1)), 1000);
    return () => clearInterval(t);
  }, [estaGrabando]);
  useEffect(() => {
    if (grabando !== null && grabando >= MAX_SEGUNDOS_VOZ) detenerGrabacion(false);
  }, [grabando]);
  // Si se cierra la conversacion grabando, se descarta.
  useEffect(() => () => detenerGrabacion(true), []);

  /** Mientras se tipea, avisa cada pocos segundos que se esta escribiendo (`ahora`: el timeStamp del evento). */
  const escribir = (valor: string, ahora: number) => {
    setTexto(valor);
    if (valor.trim() && ahora - ultimoAviso.current > AVISO_ESCRIBIENDO_MS) {
      ultimoAviso.current = ahora;
      avisarEscribiendo(con).catch(() => {});
    }
  };

  /** Pone el emoji donde esta el cursor. */
  const ponerEmoji = (emoji: string, ahora: number) => {
    const t = area.current;
    const desde = t?.selectionStart ?? texto.length;
    const hasta = t?.selectionEnd ?? texto.length;
    const nuevo = (texto.slice(0, desde) + emoji + texto.slice(hasta)).slice(0, MAX_TEXTO_CHAT);
    escribir(nuevo, ahora);
    requestAnimationFrame(() => {
      t?.focus();
      t?.setSelectionRange(desde + emoji.length, desde + emoji.length);
    });
  };

  const tipea = textoEscribiendo(escriben, con === SALA_GENERAL);

  return (
    <section className="flex min-h-0 min-w-0 flex-col" aria-label={`Conversación: ${nombre}`}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <button type="button" onClick={volver} title="Volver a las conversaciones" aria-label="Volver a las conversaciones" className="inline-flex h-9 w-9 items-center justify-center rounded-btn hover:bg-tint @3xl:hidden">
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-strong">{nombre}</p>
          <p className="truncate text-xs text-foreground/70" aria-live="polite">
            {tipea ? (
              <span className="font-semibold italic text-brand">{tipea}</span>
            ) : (
              <>
                {presencia && <span className={enLinea ? "font-semibold text-brand" : undefined}>{presencia}</span>}
                {presencia && " · "}
                {detalle}
              </>
            )}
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
                <div className={`group relative flex max-w-[85%] items-center gap-1 ${mio ? "flex-row-reverse justify-self-end" : "justify-self-start"}`} data-reacciones>
                <div className="min-w-0">
                <div className={`rounded-btn border border-line px-3 py-2 text-sm ${mio ? "bg-tint" : "bg-background"}`}>
                  {!mio && con === SALA_GENERAL && <p className="text-xs font-semibold text-brand">{m.autor}</p>}
                  {m.archivo && <Adjunto archivo={m.archivo} />}
                  {m.texto && <p className="whitespace-pre-wrap text-strong [overflow-wrap:anywhere]">{m.texto}</p>}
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
                {m.reacciones.length > 0 && (
                  <div className={`-mt-1.5 flex flex-wrap gap-1 px-2 ${mio ? "justify-end" : ""}`}>
                    {agruparReacciones(m.reacciones, yo).map((g) => (
                      <button
                        key={g.emoji}
                        type="button"
                        onClick={() => void reaccionarA(m, g.emoji)}
                        title={g.nombres.join(", ")}
                        aria-label={`${g.emoji} ${g.cantidad}: ${g.nombres.join(", ")}${g.mia ? " (tocá para sacar la tuya)" : ""}`}
                        aria-pressed={g.mia}
                        className={`inline-flex items-center gap-1 rounded-full border px-1.5 text-sm leading-6 ${g.mia ? "border-brand bg-tint" : "border-line bg-surface"}`}
                      >
                        <span>{g.emoji}</span>
                        {g.cantidad > 1 && <span className="text-xs font-semibold text-foreground/80">{g.cantidad}</span>}
                      </button>
                    ))}
                  </div>
                )}
                </div>
                <button
                  type="button"
                  onClick={() => setReaccionando((r) => (r === m.id ? null : m.id))}
                  title="Reaccionar"
                  aria-label="Reaccionar a este mensaje"
                  aria-expanded={reaccionando === m.id}
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-foreground/60 hover:bg-tint hover:text-strong focus:opacity-100 ${reaccionando === m.id ? "opacity-100" : "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"}`}
                >
                  <SmilePlus size={17} aria-hidden="true" />
                </button>
                {reaccionando === m.id && (
                  <div
                    role="menu"
                    aria-label="Reacciones"
                    className={`absolute z-10 flex gap-0.5 rounded-full border border-line bg-background p-1 shadow-lg ${i < 2 ? "top-full mt-1" : "bottom-full mb-1"} ${mio ? "right-0" : "left-0"}`}
                  >
                    {REACCIONES_CHAT.map((e) => (
                      <button
                        key={e}
                        type="button"
                        role="menuitem"
                        onClick={() => void reaccionarA(m, e)}
                        aria-label={`Reaccionar con ${e}`}
                        className={`h-9 w-9 rounded-full text-xl hover:bg-tint ${m.reacciones.some((r) => r.usuarioId === yo && r.emoji === e) ? "bg-tint" : ""}`}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                )}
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
          className="relative flex items-end gap-2 border-t border-line p-3"
        >
          {emojis && (
            <div
              role="dialog"
              aria-label="Emojis"
              onKeyDown={(ev) => ev.key === "Escape" && setEmojis(false)}
              className="absolute bottom-full left-3 z-10 mb-2 grid w-72 max-w-[calc(100%-1.5rem)] grid-cols-6 gap-1 rounded-btn border border-line bg-background p-2 shadow-lg"
            >
              {EMOJIS_CHAT.map((e) => (
                <button key={e} type="button" onClick={(ev) => ponerEmoji(e, ev.timeStamp)} className="h-10 rounded-btn text-xl hover:bg-tint" aria-label={`Emoji ${e}`}>
                  {e}
                </button>
              ))}
            </div>
          )}
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={() => setEmojis((v) => !v)}
              title="Emojis"
              aria-label="Emojis"
              aria-expanded={emojis}
              className="inline-flex h-9 w-9 items-center justify-center rounded-btn text-foreground/70 hover:bg-tint hover:text-strong"
            >
              <Smile size={20} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => archivoInput.current?.click()}
              disabled={enviando}
              title="Mandar un archivo (PDF, JPG o PNG, hasta 4 MB)"
              aria-label="Mandar un archivo"
              className="inline-flex h-9 w-9 items-center justify-center rounded-btn text-foreground/70 hover:bg-tint hover:text-strong"
            >
              <Paperclip size={20} aria-hidden="true" />
            </button>
            <input
              ref={archivoInput}
              type="file"
              accept={ARCHIVO_OT_ACCEPT}
              hidden
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                if (f) void enviarAdjunto(f);
              }}
            />
          </div>
          {grabando !== null ? (
            <div className="flex min-h-[3.5rem] min-w-0 flex-1 items-center gap-3 rounded-btn border border-line px-3" role="status">
              <span className="h-3 w-3 shrink-0 animate-pulse rounded-full bg-danger" aria-hidden="true" />
              <span className="font-semibold text-strong">Grabando {duracionLegible(grabando)}</span>
              <span className="hidden text-xs text-foreground/70 @md:inline">máximo {duracionLegible(MAX_SEGUNDOS_VOZ)}</span>
            </div>
          ) : (
          <textarea
            ref={area}
            value={texto}
            onFocus={() => setEmojis(false)}
            onChange={(ev) => escribir(ev.target.value, ev.timeStamp)}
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
          )}
          {grabando !== null ? (
            <>
              <button
                type="button"
                onClick={() => detenerGrabacion(true)}
                title="Descartar la grabación"
                aria-label="Descartar la grabación"
                className="inline-flex h-10 w-10 items-center justify-center rounded-btn text-foreground/70 hover:bg-tint hover:text-danger"
              >
                <X size={20} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => detenerGrabacion(false)} className="btn btn-primary">
                <Send size={16} aria-hidden="true" /> Enviar
              </button>
            </>
          ) : texto.trim() ? (
            <button type="submit" disabled={enviando} className="btn btn-primary">
              <Send size={16} aria-hidden="true" /> Enviar
            </button>
          ) : (
            <button type="button" onClick={() => void grabar()} disabled={enviando} className="btn btn-primary" title="Grabar una nota de voz">
              <Mic size={16} aria-hidden="true" /> Grabar
            </button>
          )}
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

/** Archivo de un mensaje: las imagenes se ven en la burbuja; el PDF, como un enlace. */
function Adjunto({ archivo }: { archivo: NonNullable<MensajeChat["archivo"]> }) {
  const url = `/api/chat/archivo/${archivo.id}`;
  if (esNotaDeVoz(archivo)) {
    return (
      <span className="mb-1 flex items-center gap-2">
        <Mic size={18} aria-hidden="true" className="shrink-0 text-brand" />
        <audio controls preload="metadata" src={url} className="h-10 w-64 max-w-full" aria-label="Nota de voz" />
      </span>
    );
  }
  if (archivo.mime.startsWith("image/")) {
    return (
      <a href={url} target="_blank" rel="noopener" className="mb-1 block" title={`Abrir ${archivo.nombre}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- archivo privado servido por la API, sin optimizar */}
        <img src={url} alt={archivo.nombre} loading="lazy" className="max-h-60 max-w-full rounded-btn border border-line object-contain" />
      </a>
    );
  }
  return (
    <a href={url} target="_blank" rel="noopener" className="mb-1 flex items-center gap-2 rounded-btn border border-line bg-surface px-2 py-1.5 hover:border-brand">
      <FileText size={20} aria-hidden="true" className="shrink-0 text-brand" />
      <span className="min-w-0">
        <span className="block truncate font-semibold text-strong">{archivo.nombre}</span>
        <span className="block text-[0.7rem] text-foreground/70">PDF · {tamanoLegible(archivo.tamano)}</span>
      </span>
    </a>
  );
}
