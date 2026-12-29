"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Maximize2, MessageCircle, X } from "lucide-react";
import { totalSinLeer, textoDeMensaje } from "@/lib/chat";
import { desbloquearAudioAlTocar } from "@/lib/sonido";
import { cerrarTarjeta, seguirResumen, tituloTarjeta, useChat } from "./estado";
import { PantallaChat } from "./PantallaChat";

/**
 * Ventana del globo: abierta o no y en que conversacion. Vive en el modulo para que siga
 * abierta al cambiar de pagina (cada pagina vuelve a montar el AppShell).
 */
let ventana: { abierta: boolean; con: number | null } = { abierta: false, con: null };

/**
 * Chat de todas las pantallas: el globo con los mensajes sin leer y una tarjeta cuando llega uno.
 * `ruta` = pantalla de chat (oficina o tablet). `flotante`: el globo va abajo a la derecha y abre
 * el chat en una ventana sobre la pagina, para chatear sin salir de donde se esta; si no, es un
 * icono de la cabecera que lleva a la pantalla del chat.
 */
export function AvisosChat({ ruta, flotante = false }: { ruta: "/chat" | "/produccion/chat"; flotante?: boolean }) {
  const e = useChat();
  const pathname = usePathname();
  const [v, setV] = useState(ventana);
  useEffect(desbloquearAudioAlTocar, []);
  useEffect(() => seguirResumen(ruta), [ruta]);
  const cambiar = (nueva: typeof ventana) => {
    ventana = nueva;
    setV(nueva);
  };
  // Escape cierra la ventana.
  useEffect(() => {
    if (!v.abierta) return;
    const escape = (ev: KeyboardEvent) => {
      if (ev.key === "Escape" && !(ev.target instanceof Element && ev.target.closest("[role=dialog] [role=dialog], [role=menu]"))) {
        ventana = { ...ventana, abierta: false };
        setV(ventana);
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [v.abierta]);

  const total = e.resumen ? totalSinLeer(e.resumen.conversaciones) : 0;
  const texto = total > 0 ? `Chat: ${total} sin leer` : "Chat";
  // En la pantalla del chat el globo no hace falta (y taparia el boton de enviar).
  const enPantallaChat = pathname === ruta;
  const abierta = flotante && v.abierta && !enPantallaChat;
  return (
    <>
      {flotante ? (
        !enPantallaChat && (
          <>
            {abierta && (
              <div
                role="dialog"
                aria-label="Chat"
                className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-background sm:inset-auto sm:bottom-24 sm:right-5 sm:h-[min(40rem,calc(100dvh-8rem))] sm:w-[26rem] sm:rounded-2xl sm:border sm:border-line sm:shadow-2xl"
              >
                <div className="flex items-center gap-2 bg-brand px-3 py-2 text-white">
                  <MessageCircle size={18} aria-hidden="true" />
                  <p className="flex-1 font-semibold">Chat interno</p>
                  <Link
                    href={v.con === null ? ruta : `${ruta}?con=${v.con}`}
                    onClick={() => cambiar({ ...ventana, abierta: false })}
                    title="Abrir el chat en pantalla completa"
                    aria-label="Abrir el chat en pantalla completa"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-btn hover:bg-white/20"
                  >
                    <Maximize2 size={16} aria-hidden="true" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => cambiar({ ...ventana, abierta: false })}
                    title="Cerrar el chat"
                    aria-label="Cerrar el chat"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-btn hover:bg-white/20"
                  >
                    <X size={18} aria-hidden="true" />
                  </button>
                </div>
                <div className="min-h-0 flex-1">
                  <PantallaChat
                    key={v.con ?? "lista"}
                    inicial={v.con}
                    ruta={ruta}
                    flotante
                    // Solo el modulo: cambiar el estado volveria a montar la charla.
                    alElegir={(con) => (ventana = { ...ventana, con })}
                  />
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => cambiar({ ...ventana, abierta: !ventana.abierta })}
              title={abierta ? "Cerrar el chat" : texto}
              aria-label={abierta ? "Cerrar el chat" : texto}
              aria-expanded={abierta}
              className={`fixed bottom-5 right-5 z-40 h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-lg transition-transform hover:scale-105 hover:bg-brand-hover ${
                abierta ? "hidden sm:inline-flex" : "inline-flex"
              }`}
            >
              {abierta ? <X size={24} aria-hidden="true" /> : <MessageCircle size={26} aria-hidden="true" />}
              {total > 0 && !abierta && (
                <span className="absolute -right-1 -top-1 min-w-6 rounded-full bg-danger px-1 text-center text-xs font-bold leading-6 text-white ring-2 ring-background">
                  {total > 99 ? "99+" : total}
                </span>
              )}
            </button>
          </>
        )
      ) : (
      <Link
        href={ruta}
        title={texto}
        aria-label={texto}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-btn text-foreground/70 transition-colors hover:bg-tint hover:text-strong"
      >
        <MessageCircle size={20} aria-hidden="true" />
        {total > 0 && (
          <span className="absolute -right-0.5 -top-0.5 min-w-5 rounded-full bg-danger px-1 text-center text-[0.7rem] font-bold leading-5 text-white">
            {total > 99 ? "99+" : total}
          </span>
        )}
      </Link>
      )}

      <div role="status" aria-live="polite" className="fixed right-4 top-20 z-50 grid w-[20rem] max-w-[calc(100vw-2rem)] gap-2">
        {e.tarjetas.map((c) => (
          <div key={c.con} className="flex items-start gap-2 rounded-btn border border-line border-l-4 border-l-brand bg-background p-3 text-sm shadow-lg">
            <MessageCircle size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            <Link
              href={`${ruta}?con=${c.con}`}
              onClick={(ev) => {
                cerrarTarjeta(c.con);
                if (flotante && !enPantallaChat) {
                  ev.preventDefault();
                  cambiar({ abierta: true, con: c.con });
                }
              }}
              className="min-w-0 flex-1"
            >
              <span className="block truncate font-semibold text-strong">{tituloTarjeta(c)}</span>
              <span className="line-clamp-2 break-words text-foreground/80">{c.ultimo ? textoDeMensaje(c.ultimo) : ""}</span>
            </Link>
            <button
              type="button"
              onClick={() => cerrarTarjeta(c.con)}
              title="Cerrar el aviso"
              aria-label="Cerrar el aviso"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-btn text-foreground/60 hover:bg-tint hover:text-strong"
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
