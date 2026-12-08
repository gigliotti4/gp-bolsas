"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

export type Tema = "claro" | "oscuro" | "sistema";
export const CLAVE_TEMA = "tema";

/** Aplica el tema al documento. Misma logica que el script inline del layout. */
export function aplicarTema(tema: Tema) {
  const oscuro =
    tema === "oscuro" || (tema === "sistema" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = oscuro ? "dark" : "light";
}

const OPCIONES: { valor: Tema; etiqueta: string; Icono: typeof Sun }[] = [
  { valor: "claro", etiqueta: "Tema claro", Icono: Sun },
  { valor: "oscuro", etiqueta: "Tema oscuro", Icono: Moon },
  { valor: "sistema", etiqueta: "Tema del sistema", Icono: Monitor },
];

function leerTema(): Tema {
  const g = localStorage.getItem(CLAVE_TEMA);
  return g === "claro" || g === "oscuro" ? g : "sistema";
}

const oyentes = new Set<() => void>();
function suscribir(cb: () => void) {
  oyentes.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    oyentes.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** Selector claro / oscuro / sistema. Se guarda en localStorage. */
export function SelectorTema() {
  // En el servidor no hay localStorage: se renderiza "sistema" y el cliente lo corrige al hidratar.
  const tema = useSyncExternalStore(suscribir, leerTema, () => "sistema" as Tema);

  useEffect(() => {
    if (tema !== "sistema") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const alCambiar = () => aplicarTema("sistema");
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, [tema]);

  function elegir(t: Tema) {
    localStorage.setItem(CLAVE_TEMA, t);
    aplicarTema(t);
    oyentes.forEach((cb) => cb());
  }

  return (
    <div role="radiogroup" aria-label="Tema" className="flex rounded-btn border border-line p-0.5">
      {OPCIONES.map(({ valor, etiqueta, Icono }) => (
        <button
          key={valor}
          type="button"
          role="radio"
          aria-checked={tema === valor}
          title={etiqueta}
          aria-label={etiqueta}
          onClick={() => elegir(valor)}
          className={`flex flex-1 items-center justify-center rounded-[4px] py-1 transition-colors ${
            tema === valor ? "bg-brand text-white" : "text-foreground/70 hover:bg-tint hover:text-strong"
          }`}
        >
          <Icono size={16} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
