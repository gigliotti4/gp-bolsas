import { randomInt } from "node:crypto";

/**
 * Armado de la cuenta de login para un vendedor que vino del listado de clientes
 * (nombre tipo "Meert, Natacha"). Puro, sin base: lo usa scripts/crear-usuarios-vendedores.ts.
 */

/** "Meert, Natacha" -> "natacha.meert"; "Ana Laura Flores" -> "ana.laura.flores". Sin tildes ni espacios. */
export function localDesdeNombre(nombre: string): string {
  const limpio = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
  const coma = nombre.indexOf(",");
  const partes =
    coma >= 0
      ? [...limpio(nombre.slice(coma + 1)), ...limpio(nombre.slice(0, coma))] // "Apellido, Nombre" -> nombre.apellido
      : limpio(nombre);
  return partes.join(".") || "vendedor";
}

/** Email provisorio que no choque con los que ya existen: agrega 2, 3... al final de la parte local. */
export function emailDisponible(nombre: string, dominio: string, ocupados: Set<string>): string {
  const base = localDesdeNombre(nombre);
  let candidato = `${base}@${dominio}`;
  for (let n = 2; ocupados.has(candidato); n++) candidato = `${base}${n}@${dominio}`;
  return candidato;
}

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"; // sin 0/O ni 1/l/I

/** Contrasena provisoria de 12 caracteres, legible para pasarla a mano. */
export function contrasenaProvisoria(largo = 12): string {
  let s = "";
  for (let i = 0; i < largo; i++) s += ALFABETO[randomInt(ALFABETO.length)];
  return s;
}
