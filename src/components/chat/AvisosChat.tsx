"use client";

import Link from "next/link";
import { useEffect } from "react";
import { MessageCircle, X } from "lucide-react";
import { totalSinLeer, textoDeMensaje } from "@/lib/chat";
import { desbloquearAudioAlTocar } from "@/lib/sonido";
import { cerrarTarjeta, seguirResumen, tituloTarjeta, useChat } from "./estado";

/** Globo del chat en la cabecera, con los mensajes sin leer, y una tarjeta cuando llega uno. `ruta` = pantalla de chat (oficina o tablet). */
export function AvisosChat({ ruta }: { ruta: "/chat" | "/produccion/chat" }) {
  const e = useChat();
  useEffect(desbloquearAudioAlTocar, []);
  useEffect(() => seguirResumen(ruta), [ruta]);

  const total = e.resumen ? totalSinLeer(e.resumen.conversaciones) : 0;
  const texto = total > 0 ? `Chat: ${total} sin leer` : "Chat";
  return (
    <>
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

      <div role="status" aria-live="polite" className="fixed right-4 top-20 z-50 grid w-[20rem] max-w-[calc(100vw-2rem)] gap-2">
        {e.tarjetas.map((c) => (
          <div key={c.con} className="flex items-start gap-2 rounded-btn border border-line border-l-4 border-l-brand bg-background p-3 text-sm shadow-lg">
            <MessageCircle size={18} className="mt-0.5 shrink-0 text-brand" aria-hidden="true" />
            <Link href={`${ruta}?con=${c.con}`} onClick={() => cerrarTarjeta(c.con)} className="min-w-0 flex-1">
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
