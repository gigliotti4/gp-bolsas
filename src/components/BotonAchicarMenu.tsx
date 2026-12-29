"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

/**
 * Icono de la cabecera, antes del titulo (solo en la computadora; el celular tiene su menu):
 * achica el menu lateral a solo iconos o lo vuelve a abrir. Lo recuerda en el navegador
 * (`localStorage.menu`) y lo aplica como `data-menu="chico"` en `<html>`: el script de
 * `layout.tsx` lo pone antes de pintar, asi no salta al cargar.
 */
export function BotonAchicarMenu() {
  const alternar = () => {
    const html = document.documentElement;
    const chico = html.dataset.menu !== "chico";
    if (chico) html.dataset.menu = "chico";
    else delete html.dataset.menu;
    try {
      localStorage.setItem("menu", chico ? "chico" : "normal");
    } catch {}
  };
  return (
    <button
      type="button"
      onClick={alternar}
      title="Achicar o agrandar el menú"
      aria-label="Achicar o agrandar el menú"
      className="-ml-2 mr-1 hidden h-9 w-9 shrink-0 items-center justify-center rounded-btn text-foreground/70 hover:bg-tint hover:text-strong md:inline-flex"
    >
      <PanelLeftClose size={20} aria-hidden="true" className="menu-chico:hidden" />
      <PanelLeftOpen size={20} aria-hidden="true" className="hidden menu-chico:block" />
    </button>
  );
}
