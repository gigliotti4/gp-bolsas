/**
 * Busqueda de texto "humana": ignora mayusculas y tildes, y acepta varias
 * palabras en cualquier orden. Sin dependencias: se usa en el navegador
 * (selector de cliente) y en el servidor (resaltado en el listado).
 */

/** "García López" -> "garcia lopez". */
export function normalizarTexto(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

/** Palabras normalizadas de la consulta, sin vacias. */
export function palabrasDeBusqueda(q: string): string[] {
  return normalizarTexto(q).split(/\s+/).filter(Boolean);
}

/** true si cada palabra de `q` aparece en alguno de los campos. Consulta vacia: siempre true. */
export function coincide(campos: (string | null | undefined)[], q: string): boolean {
  const palabras = palabrasDeBusqueda(q);
  if (palabras.length === 0) return true;
  const normalizados = campos.filter((c): c is string => !!c).map(normalizarTexto);
  return palabras.every((p) => normalizados.some((n) => n.includes(p)));
}

export type Segmento = { texto: string; marcado: boolean };

/**
 * Parte `texto` en segmentos marcando donde aparece cada palabra de `q`,
 * ignorando mayusculas y tildes. Mantiene el texto original intacto.
 */
export function segmentos(texto: string, q: string): Segmento[] {
  const palabras = palabrasDeBusqueda(q);
  if (!texto || palabras.length === 0) return [{ texto, marcado: false }];

  // Normalizado caracter por caracter, recordando a que caracter original pertenece cada uno.
  let normalizado = "";
  const origenDe: number[] = [];
  for (let i = 0; i < texto.length; i++) {
    const n = normalizarTexto(texto[i]);
    for (let k = 0; k < n.length; k++) origenDe.push(i);
    normalizado += n;
  }

  const marcado = new Array<boolean>(texto.length).fill(false);
  for (const p of palabras) {
    let desde = 0;
    for (;;) {
      const pos = normalizado.indexOf(p, desde);
      if (pos < 0) break;
      for (let k = pos; k < pos + p.length; k++) marcado[origenDe[k]] = true;
      desde = pos + 1;
    }
  }

  const salida: Segmento[] = [];
  for (let i = 0; i < texto.length; i++) {
    const ultimo = salida[salida.length - 1];
    if (ultimo && ultimo.marcado === marcado[i]) ultimo.texto += texto[i];
    else salida.push({ texto: texto[i], marcado: marcado[i] });
  }
  return salida;
}
