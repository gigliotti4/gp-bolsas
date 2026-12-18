import "server-only";
import { and, count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { pedidosWeb, presupuestos, usuarios, type PedidoWebFila } from "@/db/schema";
import { resumenPedido, type CotizacionWeb, type PedidoWeb } from "./cotizador-web";
import type { ContextoCotizacion } from "./parametros";
import type { EstadoPedidoWeb } from "./pedidos-web-estados";

/** Guarda un pedido del cotizador web con su contacto y el precio que vio el visitante. */
export async function guardarPedidoWeb(
  pedido: PedidoWeb & { contacto: NonNullable<PedidoWeb["contacto"]> },
  cot: CotizacionWeb,
  ctx: ContextoCotizacion,
): Promise<number> {
  const { contacto, ...resto } = pedido;
  const [fila] = await db
    .insert(pedidosWeb)
    .values({
      pedido: resto,
      entrada: cot.entrada,
      descripcion: cot.descripcion,
      resumen: resumenPedido(pedido),
      precio: cot.precio,
      unidadVenta: cot.unidadVenta,
      cantidad: cot.cantidad,
      subtotal: cot.subtotal,
      polimero: cot.polimero,
      dolar: ctx.dolar.venta,
      parametrosId: ctx.parametros.id,
      nombre: contacto.nombre,
      telefono: contacto.telefono,
      empresa: contacto.empresa ?? null,
      email: contacto.email ?? null,
      cuit: contacto.cuit ?? null,
      comentario: pedido.comentario ?? null,
    })
    .returning({ id: pedidosWeb.id });
  return fila.id;
}

export type PedidoWebListado = PedidoWebFila & { presupuestoNumero: string | null; atendidoPorNombre: string | null };

export async function listarPedidosWeb(estado: EstadoPedidoWeb | "todos", limite = 200): Promise<PedidoWebListado[]> {
  const filas = await db
    .select({ p: pedidosWeb, presupuestoNumero: presupuestos.numero, atendidoPorNombre: usuarios.nombre })
    .from(pedidosWeb)
    .leftJoin(presupuestos, eq(presupuestos.id, pedidosWeb.presupuestoId))
    .leftJoin(usuarios, eq(usuarios.id, pedidosWeb.atendidoPor))
    .where(estado === "todos" ? undefined : eq(pedidosWeb.estado, estado))
    .orderBy(desc(pedidosWeb.creadoEn))
    .limit(limite);
  return filas.map((f) => ({ ...f.p, presupuestoNumero: f.presupuestoNumero, atendidoPorNombre: f.atendidoPorNombre }));
}

export async function cargarPedidoWeb(id: number): Promise<PedidoWebFila | null> {
  const [fila] = await db.select().from(pedidosWeb).where(eq(pedidosWeb.id, id)).limit(1);
  return fila ?? null;
}

/** Pedidos web sin atender, para el aviso del listado de presupuestos. */
export async function pedidosWebNuevos(): Promise<number> {
  const [r] = await db.select({ n: count() }).from(pedidosWeb).where(and(eq(pedidosWeb.estado, "nuevo")));
  return Number(r?.n ?? 0);
}
