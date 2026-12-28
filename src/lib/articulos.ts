import "server-only";
import { and, asc, eq, isNotNull, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { articulos, categorias, clientes, notasVentaItems, ordenesTrabajo, presupuestoItems, type Articulo } from "@/db/schema";
import { aliasDeCliente, numerosDeClienteTomados, numeroClienteIpn, siguienteNumeroCliente } from "./articulos-ipn";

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

export type ArticuloPendienteIpn = {
  id: number;
  codigo: string;
  descripcion: string;
  clienteId: number | null;
  cliente: string | null;
  creadoEn: Date;
  /** La primera OT que lo usa, para ir a verla. */
  ot: { id: number; numero: string } | null;
  /** Lo usa alguna OT, presupuesto o nota de venta: si no, se puede quitar. */
  enUso: boolean;
};

/** Codigos nuevos que genero el sistema y faltan dar de alta en iPN (`articulos.pendiente_ipn`). */
export async function articulosPendientesIpn(): Promise<ArticuloPendienteIpn[]> {
  const otId = sql<number | null>`(select o.id from ${ordenesTrabajo} o where o.codigo_interno = ${articulos.codigo} order by o.id limit 1)`;
  const otNumero = sql<string | null>`(select o.numero from ${ordenesTrabajo} o where o.codigo_interno = ${articulos.codigo} order by o.id limit 1)`;
  const filas = await db
    .select({
      id: articulos.id,
      codigo: articulos.codigo,
      descripcion: articulos.descripcion,
      clienteId: articulos.clienteId,
      cliente: clientes.razonSocial,
      creadoEn: articulos.creadoEn,
      otId,
      otNumero,
      enUso: codigoEnUso(sql`${articulos.codigo}`),
    })
    .from(articulos)
    .leftJoin(clientes, eq(articulos.clienteId, clientes.id))
    .where(and(eq(articulos.pendienteIpn, true), eq(articulos.activo, true)))
    .orderBy(asc(articulos.creadoEn), asc(articulos.id));
  return filas.map(({ otId: id, otNumero: numero, ...f }) => ({ ...f, ot: id !== null && numero !== null ? { id, numero } : null }));
}

/** Si el codigo lo usa una OT, un item de presupuesto o un renglon de nota de venta. */
export function codigoEnUso(codigo: SQL) {
  return sql<boolean>`(exists (select 1 from ${ordenesTrabajo} o where o.codigo_interno = ${codigo})
    or exists (select 1 from ${presupuestoItems} i where i.codigo_interno = ${codigo})
    or exists (select 1 from ${notasVentaItems} n where n.codigo = ${codigo}))`;
}

/** Cuantos codigos faltan dar de alta en iPN (el recuadro de Inicio). */
export async function contarPendientesIpn(): Promise<number> {
  const [fila] = await db
    .select({ n: sql<number>`count(*)` })
    .from(articulos)
    .where(and(eq(articulos.pendienteIpn, true), eq(articulos.activo, true)));
  return Number(fila?.n ?? 0);
}

/** Si el codigo es de un articulo que falta dar de alta en iPN (para avisarlo en la OT). */
export async function pendienteEnIpn(codigo: string | null): Promise<boolean> {
  if (!codigo?.trim()) return false;
  const [fila] = await db
    .select({ id: articulos.id })
    .from(articulos)
    .where(and(eq(articulos.codigo, codigo.trim()), eq(articulos.pendienteIpn, true), eq(articulos.activo, true)))
    .limit(1);
  return fila !== undefined;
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

type Ejecutor = Pick<typeof db, "select" | "selectDistinct">;

/** Codigos de diseno ya usados fuera del catalogo: en presupuestos, notas de venta y OT. */
async function codigosUsadosFueraDelCatalogo(ejecutor: Ejecutor): Promise<string[]> {
  const listas = await Promise.all([
    ejecutor.selectDistinct({ codigo: presupuestoItems.codigoInterno }).from(presupuestoItems).where(isNotNull(presupuestoItems.codigoInterno)),
    ejecutor.selectDistinct({ codigo: notasVentaItems.codigo }).from(notasVentaItems).where(isNotNull(notasVentaItems.codigo)),
    ejecutor.selectDistinct({ codigo: ordenesTrabajo.codigoInterno }).from(ordenesTrabajo).where(isNotNull(ordenesTrabajo.codigoInterno)),
  ]);
  return listas.flat().flatMap((f) => (f.codigo === null ? [] : [f.codigo]));
}

/** Todos los codigos de diseno: el catalogo y los usados en presupuestos, notas de venta y OT. */
export async function codigosDeDiseno(ejecutor: Ejecutor): Promise<{ catalogo: string[]; usados: string[] }> {
  const [catalogo, otros] = await Promise.all([ejecutor.select({ codigo: articulos.codigo }).from(articulos), codigosUsadosFueraDelCatalogo(ejecutor)]);
  const deCatalogo = catalogo.map((f) => f.codigo);
  return { catalogo: deCatalogo, usados: [...new Set([...deCatalogo, ...otros])] };
}

/**
 * Numeros de cliente en uso y el que le toca a un cliente sin numero de iPN (`siguienteNumeroCliente`).
 * Dentro de una transaccion, despues del lock 7301 que serializa la asignacion.
 */
export async function numerosDeCliente(ejecutor: Ejecutor, usados: readonly string[]): Promise<{ tomados: Set<number>; siguiente: number }> {
  const codigos = (await ejecutor.select({ codigo: clientes.codigo }).from(clientes).where(isNotNull(clientes.codigo))).map((c) => c.codigo);
  return { tomados: numerosDeClienteTomados(codigos, usados), siguiente: siguienteNumeroCliente(codigos, usados) };
}

/**
 * Lo que necesita el editor de OT para proponer el codigo de un diseno nuevo (`codigoNuevoParaCliente`):
 * los codigos ya usados y el numero que le tocaria a un cliente que todavia no tiene el de iPN.
 */
export async function codigosParaOt(): Promise<{ usados: string[]; proximoNumeroCliente: number }> {
  const { usados } = await codigosDeDiseno(db);
  const { siguiente } = await numerosDeCliente(db, usados);
  return { usados, proximoNumeroCliente: siguiente };
}

/**
 * Contexto para armar los codigos de articulo de una nota de venta. Acepta la
 * transaccion para leer y asignar el numero del cliente dentro de ella.
 */
export async function contextoCodigos(
  ejecutor: Ejecutor,
  cliente: { codigo: string | null; razonSocial: string; nombreFantasia: string | null },
): Promise<ContextoCodigos> {
  const { catalogo, usados } = await codigosDeDiseno(ejecutor);
  let numeroCliente = numeroClienteIpn(cliente.codigo);
  const numeroNuevo = numeroCliente === null;
  if (numeroCliente === null) numeroCliente = (await numerosDeCliente(ejecutor, usados)).siguiente;
  return { numeroCliente, numeroNuevo, alias: aliasDeCliente(cliente), catalogo: new Set(catalogo), usados };
}
