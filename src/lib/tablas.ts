/**
 * Tablas como tarjetas en el celular: cada celda lleva el nombre de su columna
 * (`data-label`), que el CSS muestra a la izquierda. Modulo puro: lo usa `TablasEnCards`.
 */

export type CeldaCabecera = { texto: string; colSpan: number };

/** Nombre de cada columna, repetido en las que abarca una cabecera con colSpan. */
export function etiquetasDeColumnas(cabecera: CeldaCabecera[]): string[] {
  return cabecera.flatMap((c) => Array<string>(Math.max(1, c.colSpan)).fill(limpiarEtiqueta(c.texto)));
}

/** Etiqueta de cada celda de una fila, por la columna en que empieza (respeta los colSpan de la fila). */
export function etiquetasDeFila(etiquetas: string[], colSpans: number[]): string[] {
  let columna = 0;
  return colSpans.map((span) => {
    // Una celda que ocupa toda la fila (p. ej. "No hay resultados") no lleva etiqueta.
    const etiqueta = span >= etiquetas.length && etiquetas.length > 1 ? "" : (etiquetas[columna] ?? "");
    columna += Math.max(1, span);
    return etiqueta;
  });
}

/** Una sola linea, sin espacios de mas. */
export function limpiarEtiqueta(texto: string): string {
  return texto.replace(/\s+/g, " ").trim();
}
