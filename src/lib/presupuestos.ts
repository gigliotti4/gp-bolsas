import "server-only";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  clientes,
  presupuestoItems,
  presupuestos,
  usuarios,
  type Cliente,
  type Presupuesto,
  type PresupuestoItem,
} from "@/db/schema";

export type PresupuestoCompleto = {
  p: Presupuesto;
  cliente: Cliente;
  vendedor: string;
  items: PresupuestoItem[];
  /** Suma de cantidad x precio de los items que tienen cantidad. Sin IVA. */
  total: number;
  /** Fecha hasta la que es valido el presupuesto. */
  vence: Date;
};

/** Presupuesto con cliente, vendedor e items. Null si no existe. */
export async function cargarPresupuesto(id: number): Promise<PresupuestoCompleto | null> {
  const [fila] = await db
    .select({ p: presupuestos, cliente: clientes, vendedor: usuarios.nombre })
    .from(presupuestos)
    .innerJoin(clientes, eq(presupuestos.clienteId, clientes.id))
    .innerJoin(usuarios, eq(presupuestos.vendedorId, usuarios.id))
    .where(eq(presupuestos.id, id))
    .limit(1);
  if (!fila) return null;

  const items = await db
    .select()
    .from(presupuestoItems)
    .where(eq(presupuestoItems.presupuestoId, id))
    .orderBy(asc(presupuestoItems.orden));

  const total = items.reduce((acc, it) => acc + (it.cantidad ?? 0) * it.precio, 0);
  const vence = new Date(fila.p.creadoEn.getTime() + fila.p.validezDias * 86_400_000);
  return { ...fila, items, total, vence };
}
