import "server-only";
import { polimeroAPagar } from "./presupuesto-input";
import { asc, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import {
  clientes,
  presupuestoEventos,
  presupuestoItems,
  presupuestos,
  usuarios,
  ventasIpn,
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
  /** Polimero que se cobra (0 si no se cobra). */
  polimero: number;
  /** Total + polimero ("Total Completo" del Excel): lo que paga el cliente sin IVA. */
  totalCompleto: number;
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
  const polimero = polimeroAPagar(items, fila.p.cobraPolimero);
  const vence = new Date(fila.p.creadoEn.getTime() + fila.p.validezDias * 86_400_000);
  return { ...fila, items, total, polimero, totalCompleto: total + polimero, vence };
}

/**
 * Clientes que ya compraron: con un presupuesto aceptado, con ventas
 * importadas de iPN o con fecha de ultima venta del sistema anterior. El
 * polimero se cobra en la primera compra, asi que a estos no se les precarga.
 */
export async function clientesConCompras(): Promise<number[]> {
  const [aceptados, conVentas, conUltimaVenta] = await Promise.all([
    db.selectDistinct({ id: presupuestos.clienteId }).from(presupuestos).where(eq(presupuestos.estado, "aceptado")),
    db.selectDistinct({ id: ventasIpn.clienteId }).from(ventasIpn).where(isNotNull(ventasIpn.clienteId)),
    db.select({ id: clientes.id }).from(clientes).where(isNotNull(clientes.fechaUltimaVenta)),
  ]);
  const ids = new Set<number>();
  for (const f of [...aceptados, ...conVentas, ...conUltimaVenta]) if (f.id !== null) ids.add(f.id);
  return [...ids];
}

export type EventoPresupuesto = {
  id: number;
  tipo: "estado" | "nota";
  de: Presupuesto["estado"] | null;
  a: Presupuesto["estado"] | null;
  nota: string | null;
  usuario: string;
  creadoEn: Date;
};

/** Bitacora del presupuesto, lo mas nuevo primero. */
export async function eventosDePresupuesto(presupuestoId: number): Promise<EventoPresupuesto[]> {
  return db
    .select({
      id: presupuestoEventos.id,
      tipo: presupuestoEventos.tipo,
      de: presupuestoEventos.de,
      a: presupuestoEventos.a,
      nota: presupuestoEventos.nota,
      usuario: usuarios.nombre,
      creadoEn: presupuestoEventos.creadoEn,
    })
    .from(presupuestoEventos)
    .innerJoin(usuarios, eq(presupuestoEventos.usuarioId, usuarios.id))
    .where(eq(presupuestoEventos.presupuestoId, presupuestoId))
    .orderBy(desc(presupuestoEventos.creadoEn), desc(presupuestoEventos.id));
}
