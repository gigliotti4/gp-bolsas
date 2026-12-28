/**
 * Si el que mando un pedido web ya es cliente: se reconoce por el CUIT (el unico dato que no se repite entre
 * clientes). Puro, sin base: los candidatos los trae `clientesPorCuit` (pedidos-web.ts).
 */
import { normalizarCuit, validarCuit } from "./cuit";

export type ClienteDelCuit = { id: number; nombre: string; vendedorId: number | null; vendedor: string | null };

export type CoincidenciaCuit =
  /** El pedido no trae CUIT (o no es valido): no se puede saber. */
  | { tipo: "sin-cuit" }
  /** El CUIT no esta cargado en ningun cliente: es nuevo. */
  | { tipo: "nuevo" }
  /** Ya es cliente y el usuario lo puede ver (puede haber mas de uno con el mismo CUIT). */
  | { tipo: "cliente"; clientes: ClienteDelCuit[] }
  /** Es cliente de otro vendedor: no se muestra cual, solo de quien es. */
  | { tipo: "ajeno"; vendedores: string[] };

/** Los 11 digitos del CUIT del pedido, o null si no trae uno valido. */
export function cuitBuscable(cuit: string | null | undefined): string | null {
  return cuit && validarCuit(cuit) ? normalizarCuit(cuit) : null;
}

/**
 * Que decir del pedido segun los clientes con su CUIT (`porCuit`, de `clientesPorCuit`). `alAlcance` es
 * `clienteAlAlcance` del usuario: sin "clientes.todos" solo ve los de su vendedor, y de los demas se dice
 * solo de quien son.
 */
export function coincidenciaPorCuit(
  cuit: string | null | undefined,
  porCuit: ReadonlyMap<string, readonly ClienteDelCuit[]>,
  alAlcance: (vendedorId: number | null) => boolean,
): CoincidenciaCuit {
  const buscable = cuitBuscable(cuit);
  if (!buscable) return { tipo: "sin-cuit" };
  const candidatos = porCuit.get(buscable) ?? [];
  if (!candidatos.length) return { tipo: "nuevo" };
  const visibles = candidatos.filter((c) => alAlcance(c.vendedorId));
  if (visibles.length) return { tipo: "cliente", clientes: visibles };
  return { tipo: "ajeno", vendedores: [...new Set(candidatos.map((c) => c.vendedor ?? "sin vendedor"))] };
}

/** En una linea, para el aviso en vivo de la cabecera. Null si el pedido no trae CUIT. */
export function textoCoincidencia(c: CoincidenciaCuit): string | null {
  if (c.tipo === "cliente") return `Ya es cliente: ${c.clientes.map((x) => x.nombre).join(" · ")}`;
  if (c.tipo === "ajeno") return `Ya es cliente de ${c.vendedores.join(" y ")}`;
  if (c.tipo === "nuevo") return "Cliente nuevo";
  return null;
}
