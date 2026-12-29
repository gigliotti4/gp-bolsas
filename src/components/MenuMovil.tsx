"use client";

import { useRef } from "react";
import { Menu, X } from "lucide-react";

/**
 * Menu del celular: un boton en la cabecera que abre el panel a pantalla completa
 * (`PanelMovil`). El contenido (`children`) llega armado del servidor, con los permisos.
 */
export function MenuMovil({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const cerrar = () => ref.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        title="Abrir el menú"
        aria-label="Abrir el menú"
        aria-haspopup="dialog"
        className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-btn text-strong transition-colors hover:bg-tint md:hidden"
      >
        <Menu size={24} aria-hidden="true" />
      </button>
      <dialog
        ref={ref}
        aria-label="Menú"
        onClick={(e) => {
          // El <dialog> no tiene relleno: si el toque le llega directo, fue en el fondo.
          const tocado = e.target as HTMLElement;
          if (tocado === e.currentTarget || tocado.closest("a")) cerrar();
        }}
        className="modal m-0 h-dvh max-h-none w-full max-w-none bg-tint p-0 text-foreground"
      >
        <div className="flex min-h-full flex-col">
          <button
            type="button"
            onClick={cerrar}
            title="Cerrar el menú"
            aria-label="Cerrar el menú"
            className="absolute right-2 top-3 inline-flex h-11 w-11 items-center justify-center rounded-btn text-white"
          >
            <X size={22} aria-hidden="true" />
          </button>
          {children}
        </div>
      </dialog>
    </>
  );
}
