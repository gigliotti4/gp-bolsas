import "server-only";
import { asc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { articulos, categorias, clientes, notasVentaItems, presupuestoItems, type Articulo } from "@/db/schema";
import { aliasDeCliente, numeroClienteIpn, siguienteNumeroCliente } from "./articulos-ipn";

export type ArticuloListado = Articulo & { cliente: string | null; categoria: string | null };

/** Catalogo activo con nombre de cliente y categoria (la busqueda se hace en memoria con `coincide`). */
export async function listarArticulos(): Promise<ArticuloListado[]> {
  const filas = await db
    .select({ a: articulos, cliente: clientes.razonSocial, categoria: categorias.nombre })
    .from(articulos)
    .leftJoin(clientes, eq(articulos.clienteId, clientes.id))
    .leftJoin(categorias, eq(articulos.categoriaId, categorias.id))
    .where(eq(articulos.activo, true))
    .orderBy(asc(articulos.codigo))
    .limit(5000);
  return filas.map((f) => ({ ...f.a, cliente: f.cliente, categoria: f.categoria }));
}

export async function listarCategorias() {
  return db.select().from(categorias).where(eq(categorias.activo, true)).orderBy(asc(categorias.nombre));
}

export type ArticuloEditor = { id: number; codigo: string; descripcion: string; clienteId: number | null; precioLista: number | null };

/** Lo minimo que necesita el editor de presupuesto para elegir un articulo. */
export async function articulosParaEditor(): Promise<ArticuloEditor[]> {
  return db
    .select({
      id: articulos.id,
      codigo: articulos.codigo,
      descripcion: articulos.descripcion,
      clienteId: articulos.clienteId,
      precioLista: articulos.precioLista,
    })
    .from(articulos)
    .where(eq(articulos.activo, true))
    .orderBy(asc(articulos.codigo))
    .limit(5000);
}

export async function articulosDeCliente(clienteId: number): Promise<ArticuloListado[]> {
  const filas = await db
    .select({ a: articulos, categoria: categorias.nombre })
    .from(articulos)
    .leftJoin(categorias, eq(articulos.categoriaId, categorias.id))
    .where(eq(articulos.clienteId, clienteId))
    .orderBy(asc(articulos.codigo));
  return filas.map((f) => ({ ...f.a, cliente: null, categoria: f.categoria }));
}

/** Codigos internos ya usados en presupuestos (disenos nuevos que todavia no estan en el catalogo de iPN). */
export async function codigosUsadosEnPresupuestos(): Promise<string[]> {
  const filas = await db
    .selectDistinct({ codigo: presupuestoItems.codigoInterno })
    .from(presupuestoItems)
    .where(isNotNull(presupuestoItems.codigoInterno));
  return filas.map((f) => f.codigo).filter((c): c is string => c !== null);
}

/** Lo que necesita `codigosParaRenglones`: numero y apodo del cliente, catalogo y codigos ya usados. */
export type ContextoCodigos = {
  numeroCliente: number;
  /** True si el cliente no tenia numero y hay que guardarle `numeroCliente` en `clientes.codigo`. */
  numeroNuevo: boolean;
  alias: string;
  catalogo: Set<string>;
  usados: string[];
};

/**
 * Contexto para armar los codigos de articulo de una nota de venta. Acepta la
 * transaccion para leer y asignar el numero del cliente dentro de ella.
 */
export async function contextoCodigos(
  ejecutor: Pick<typeof db, "select" | "selectDistinct">,
  cliente: { codigo: string | null; razonSocial: string; nombreFantasia: string | null },
): Promise<ContextoCodigos> {
  const [catalogo, enPresupuestos, enNotas] = await Promise.all([
    ejecutor.select({ codigo: articulos.codigo }).from(articulos),
    ejecutor.selectDistinct({ codigo: presupuestoItems.codigoInterno }).from(presupuestoItems).where(isNotNull(presupuestoItems.codigoInterno)),
    ejecutor.selectDistinct({ codigo: notasVentaItems.codigo }).from(notasVentaItems).where(isNotNull(notasVentaItems.codigo)),
  ]);
  let numeroCliente = numeroClienteIpn(cliente.codigo);
  const numeroNuevo = numeroCliente === null;
  if (numeroCliente === null) {
    const codigos = await ejecutor.select({ codigo: clientes.codigo }).from(clientes).where(isNotNull(clientes.codigo));
    numeroCliente = siguienteNumeroCliente(codigos.map((c) => c.codigo));
  }
  const usados = [...catalogo, ...enPresupuestos, ...enNotas].map((f) => f.codigo).filter((c): c is string => c !== null);
  return { numeroCliente, numeroNuevo, alias: aliasDeCliente(cliente), catalogo: new Set(catalogo.map((f) => f.codigo)), usados };
}
