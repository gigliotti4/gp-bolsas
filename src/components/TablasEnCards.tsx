"use client";

import { useEffect } from "react";
import { etiquetasDeColumnas, etiquetasDeFila } from "@/lib/tablas";

/**
 * En el celular cada tabla se ve como tarjetas, una por fila (CSS en `globals.css`, "Tablas
 * como tarjetas"). Esto le pone a cada celda el nombre de su columna, sacado de la ultima
 * fila de la cabecera, y lo repite cuando la pagina cambia (filtros, cargar mas, refrescos).
 * Una tabla con la clase `sin-cards` queda como tabla.
 *
 * Solo toca una tabla que React ya hidrato: si le agrega atributos antes, React avisa que
 * el HTML del servidor no coincide. Las que todavia no (las que llegan en un Suspense) se
 * reintentan en un rato.
 */
export function TablasEnCards() {
  useEffect(() => {
    let pendiente = 0;
    let reintento = 0;
    let intentos = 0;
    const etiquetar = () => {
      pendiente = 0;
      let faltan = false;
      for (const tabla of document.querySelectorAll<HTMLTableElement>("table:not(.sin-cards)")) {
        if (!hidratada(tabla)) {
          faltan = true;
          continue;
        }
        const cabecera = tabla.tHead?.rows[tabla.tHead.rows.length - 1];
        if (!cabecera) continue;
        const etiquetas = etiquetasDeColumnas([...cabecera.cells].map((c) => ({ texto: c.textContent ?? "", colSpan: c.colSpan })));
        for (const cuerpo of [...tabla.tBodies, ...(tabla.tFoot ? [tabla.tFoot] : [])]) {
          for (const fila of cuerpo.rows) {
            const celdas = [...fila.cells];
            etiquetasDeFila(etiquetas, celdas.map((c) => c.colSpan)).forEach((etiqueta, i) => {
              if (celdas[i].dataset.label !== etiqueta) celdas[i].dataset.label = etiqueta;
            });
          }
        }
      }
      clearTimeout(reintento);
      // Hasta unos 10 s; un cambio en la pagina vuelve a empezar la cuenta.
      if (faltan && ++intentos < 35) reintento = window.setTimeout(etiquetar, 300);
    };
    etiquetar();
    // Solo vuelve a etiquetar cuando entran o salen nodos (no por los propios data-label).
    const observador = new MutationObserver(() => {
      intentos = 0;
      if (!pendiente) pendiente = requestAnimationFrame(etiquetar);
    });
    observador.observe(document.body, { childList: true, subtree: true });
    return () => {
      observador.disconnect();
      if (pendiente) cancelAnimationFrame(pendiente);
      clearTimeout(reintento);
    };
  }, []);
  return null;
}

/** React deja su fibra en cada elemento que hidrato o creo. */
function hidratada(el: Element): boolean {
  return Object.keys(el).some((k) => k.startsWith("__reactFiber$"));
}
