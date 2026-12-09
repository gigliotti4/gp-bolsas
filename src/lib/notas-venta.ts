import "server-only";
import { and, asc, desc, eq, max, type SQL } from "drizzle-orm";
import { db } from "@/db";
import {
  clientes,
  notasVenta,
  notasVentaItems,
  presupuestos,
  usuarios,
  vendedores,
  type Cliente,
  type NotaVenta,
  type NotaVentaItem,
} from "@/db/schema";
import { PUNTO_VENTA_NOTA_VENTA, siguienteNumeroNotaVenta } from "@/lib/nota-venta";

export type NotaVentaResumen = Pick<NotaVenta, "id" | "puntoVenta" | "numero" | "fecha" | "total" | "estado">;

/** Notas de venta del presupuesto, la mas nueva primero. */
export async function notasDePresupuesto(presupuestoId: number): Promise<NotaVentaResumen[]> {
  return db
    .select({
      id: notasVenta.id,
      puntoVenta: notasVenta.puntoVenta,
      numero: notasVenta.numero,
      fecha: notasVenta.fecha,
      total: notasVenta.total,
      estado: notasVenta.estado,
    })
    .from(notasVenta)
    .where(eq(notasVenta.presupuestoId, presupuestoId))
    .orderBy(desc(notasVenta.numero));
}

export type NotaVentaCompleta = {
  nota: NotaVenta;
  cliente: Cliente;
  items: NotaVentaItem[];
  presupuesto: { id: number; numero: string; vendedorId: number };
  creadoPor: string;
};

export async function cargarNotaVenta(id: number): Promise<NotaVentaCompleta | null> {
  const [fila] = await db
    .select({
      nota: notasVenta,
      cliente: clientes,
      presupuesto: { id: presupuestos.id, numero: presupuestos.numero, vendedorId: presupuestos.vendedorId },
      creadoPor: usuarios.nombre,
    })
    .from(notasVenta)
    .innerJoin(clientes, eq(notasVenta.clienteId, clientes.id))
    .innerJoin(presupuestos, eq(notasVenta.presupuestoId, presupuestos.id))
    .innerJoin(usuarios, eq(notasVenta.creadoPor, usuarios.id))
    .where(eq(notasVenta.id, id))
    .limit(1);
  if (!fila) return null;
  const items = await db.select().from(notasVentaItems).where(eq(notasVentaItems.notaId, id)).orderBy(asc(notasVentaItems.orden));
  return { ...fila, items };
}

export type NotaVentaFila = NotaVentaResumen & { cliente: string; presupuestoId: number; presupuesto: string; vendedor: string | null };

/** Listado, la mas nueva primero. Con `creadoPor`, solo las de presupuestos de ese usuario. */
export async function listarNotasVenta(opciones: { soloPresupuestosDe?: number; limite?: number } = {}): Promise<NotaVentaFila[]> {
  const filtros: SQL[] = [];
  if (opciones.soloPresupuestosDe !== undefined) filtros.push(eq(presupuestos.vendedorId, opciones.soloPresupuestosDe));
  return db
    .select({
      id: notasVenta.id,
      puntoVenta: notasVenta.puntoVenta,
      numero: notasVenta.numero,
      fecha: notasVenta.fecha,
      total: notasVenta.total,
      estado: notasVenta.estado,
      cliente: clientes.razonSocial,
      presupuestoId: presupuestos.id,
      presupuesto: presupuestos.numero,
      vendedor: notasVenta.vendedor,
    })
    .from(notasVenta)
    .innerJoin(clientes, eq(notasVenta.clienteId, clientes.id))
    .innerJoin(presupuestos, eq(notasVenta.presupuestoId, presupuestos.id))
    .where(filtros.length ? and(...filtros) : undefined)
    .orderBy(desc(notasVenta.puntoVenta), desc(notasVenta.numero))
    .limit(opciones.limite ?? 300);
}

/** Numero que tendria la proxima nota (se confirma al guardar). */
export async function proximoNumeroNotaVenta(): Promise<number> {
  const [f] = await db
    .select({ ultimo: max(notasVenta.numero) })
    .from(notasVenta)
    .where(eq(notasVenta.puntoVenta, PUNTO_VENTA_NOTA_VENTA));
  return siguienteNumeroNotaVenta(f?.ultimo ?? null);
}

/**
 * Nombre del vendedor que se imprime: el vendedor vinculado al usuario que hizo
 * el presupuesto, si no el asignado al cliente, si no el nombre del usuario.
 */
export async function vendedorParaNota(usuarioPresupuesto: number, vendedorDelCliente: number | null): Promise<string | null> {
  const [u] = await db
    .select({ nombre: usuarios.nombre, vendedor: vendedores.nombre })
    .from(usuarios)
    .leftJoin(vendedores, eq(usuarios.vendedorId, vendedores.id))
    .where(eq(usuarios.id, usuarioPresupuesto))
    .limit(1);
  if (u?.vendedor) return u.vendedor;
  if (vendedorDelCliente !== null) {
    const [v] = await db.select({ nombre: vendedores.nombre }).from(vendedores).where(eq(vendedores.id, vendedorDelCliente)).limit(1);
    if (v) return v.nombre;
  }
  return u?.nombre ?? null;
}
