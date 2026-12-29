/**
 * Notas de la OT: las escribe cualquier usuario que pueda abrirla, en la oficina
 * o en la tablet de su sector. Puro: lo comparten las actions, las pantallas y los tests.
 */
import type { Permiso } from "../permisos";
import type { Sector } from "./opciones";

export const MAX_TEXTO_NOTA = 2000;

type Quien = { id: number; permisos: readonly Permiso[]; sector: Sector | null };

/**
 * Quien ve y escribe las notas de una OT: los mismos que la pueden abrir. En la
 * oficina, con "ordenes.ver"; en la tablet, quien supervisa o el sector que la trabaja.
 */
export function accedeANotas(u: Quien, sectoresDeLaOt: readonly Sector[]): boolean {
  if (u.permisos.includes("ordenes.ver")) return true;
  if (!u.permisos.includes("produccion.tablet")) return false;
  return u.permisos.includes("ordenes.editar") || (u.sector !== null && sectoresDeLaOt.includes(u.sector));
}

/** Borra una nota quien la escribio o quien edita las OT. */
export function puedeBorrarNota(u: Quien, autorId: number): boolean {
  return u.id === autorId || u.permisos.includes("ordenes.editar");
}

/** Texto listo para guardar, o null si quedo vacio o es demasiado largo. */
export function limpiarNota(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  // Postgres no admite el caracter nulo en un text.
  const texto = valor.replaceAll("\u0000", "").replace(/\r\n?/g, "\n").trim();
  return texto && texto.length <= MAX_TEXTO_NOTA ? texto : null;
}
