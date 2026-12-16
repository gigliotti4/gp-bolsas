import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  clientes,
  ordenesTrabajo,
  presupuestoItems,
  presupuestos,
  usuarios,
  type Cliente,
  type OrdenTrabajo,
} from "@/db/schema";
import type { OrigenPresupuesto } from "@/lib/ot/desde-presupuesto";
import type { EstadoOt } from "@/lib/ot/opciones";

export type OrdenCompleta = {
  o: OrdenTrabajo;
  cliente: Cliente;
  creadoPor: string;
  presupuesto: { id: number; numero: string } | null;
};

/** Orden con cliente, usuario que la creo y presupuesto de origen. Null si no existe. */
export async function cargarOrden(id: number): Promise<OrdenCompleta | null> {
  const [fila] = await db
    .select({
      o: ordenesTrabajo,
      cliente: clientes,
      creadoPor: usuarios.nombre,
      presupuestoId: presupuestos.id,
      presupuestoNumero: presupuestos.numero,
    })
    .from(ordenesTrabajo)
    .innerJoin(clientes, eq(ordenesTrabajo.clienteId, clientes.id))
    .innerJoin(usuarios, eq(ordenesTrabajo.creadoPor, usuarios.id))
    .leftJoin(presupuestos, eq(ordenesTrabajo.presupuestoId, presupuestos.id))
    .where(eq(ordenesTrabajo.id, id))
    .limit(1);
  if (!fila) return null;
  return {
    o: fila.o,
    cliente: fila.cliente,
    creadoPor: fila.creadoPor,
    presupuesto:
      fila.presupuestoId !== null && fila.presupuestoNumero !== null
        ? { id: fila.presupuestoId, numero: fila.presupuestoNumero }
        : null,
  };
}

export type OrigenCargado = OrigenPresupuesto & {
  presupuestoNumero: string;
  presupuestoEstado: string;
  /** Quien hizo el presupuesto, para el alcance (presupuestos.todos). */
  presupuestoVendedorId: number;
  orden: number;
};

/** Item de presupuesto con lo necesario para precargar una OT. Null si no existe. */
export async function cargarOrigenPresupuesto(itemId: number): Promise<OrigenCargado | null> {
  const [f] = await db
    .select({
      presupuestoId: presupuestos.id,
      presupuestoNumero: presupuestos.numero,
      presupuestoEstado: presupuestos.estado,
      presupuestoVendedorId: presupuestos.vendedorId,
      clienteId: presupuestos.clienteId,
      orden: presupuestoItems.orden,
      descripcion: presupuestoItems.descripcion,
      codigoInterno: presupuestoItems.codigoInterno,
      cantidad: presupuestoItems.cantidad,
      entrada: presupuestoItems.entrada,
      resultado: presupuestoItems.resultado,
    })
    .from(presupuestoItems)
    .innerJoin(presupuestos, eq(presupuestoItems.presupuestoId, presupuestos.id))
    .where(eq(presupuestoItems.id, itemId))
    .limit(1);
  if (!f) return null;
  return {
    presupuestoId: f.presupuestoId,
    presupuestoItemId: itemId,
    presupuestoNumero: f.presupuestoNumero,
    presupuestoEstado: f.presupuestoEstado,
    presupuestoVendedorId: f.presupuestoVendedorId,
    clienteId: f.clienteId,
    orden: f.orden,
    descripcion: f.descripcion,
    codigoInterno: f.codigoInterno,
    cantidad: f.cantidad,
    entrada: f.entrada,
    resultado: { kgPor1000m: f.resultado.kgPor1000m, unidPor1000m: f.resultado.unidPor1000m },
  };
}

export type OrdenResumen = {
  id: number;
  numero: string;
  estado: EstadoOt;
  presupuestoItemId: number | null;
  trabajo: string;
};

/** OTs generadas a partir de un presupuesto, la mas nueva primero. */
export async function ordenesDePresupuesto(presupuestoId: number): Promise<OrdenResumen[]> {
  return db
    .select({
      id: ordenesTrabajo.id,
      numero: ordenesTrabajo.numero,
      estado: ordenesTrabajo.estado,
      presupuestoItemId: ordenesTrabajo.presupuestoItemId,
      trabajo: ordenesTrabajo.trabajo,
    })
    .from(ordenesTrabajo)
    .where(eq(ordenesTrabajo.presupuestoId, presupuestoId))
    .orderBy(desc(ordenesTrabajo.id));
}
