import "server-only";
import { and, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { clientes, pedidosWeb, pedidosWebArchivos, presupuestos, usuarios, vendedores, type PedidoWebFila } from "@/db/schema";
import type { ArchivoPedido, TipoArchivoPedido } from "./archivos-pedido";
import { cuitBuscable, type ClienteDelCuit } from "./cliente-de-pedido";
import { CONDICION_WEB, CON_FACTURA_WEB, resumenPedido, type CotizacionWeb, type PedidoWeb } from "./cotizador-web";
import type { ContextoCotizacion } from "./parametros";
import type { EstadoPedidoWeb } from "./pedidos-web-estados";
import { avisarPedidoWeb } from "./push-avisos";

/**
 * Guarda un pedido del cotizador web con su contacto y el precio que vio el visitante,
 * y en la misma transaccion los archivos que mando (logo y vista previa de la bolsa).
 */
export async function guardarPedidoWeb(
  pedido: PedidoWeb & { contacto: NonNullable<PedidoWeb["contacto"]> },
  cot: CotizacionWeb,
  ctx: ContextoCotizacion,
  asistente?: { conversacionId: number; evento: string },
  archivos: ArchivoPedido[] = [],
): Promise<number> {
  const { contacto, ...resto } = pedido;
  const guardado = await db.transaction(async (tx) => {
    const [fila] = await tx
      .insert(pedidosWeb)
      .values({
        origen: asistente ? "asistente" : "cotizador",
        conversacionId: asistente?.conversacionId ?? null,
        eventoAsistente: asistente?.evento ?? null,
        pedido: { ...resto, condicion: CONDICION_WEB, conFactura: CON_FACTURA_WEB },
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
      // El mismo llamado del asistente puede llegar dos veces: devuelve el pedido que ya esta.
      .onConflictDoNothing({ target: pedidosWeb.eventoAsistente })
      .returning({ id: pedidosWeb.id });
    if (fila) {
      if (archivos.length > 0) {
        await tx.insert(pedidosWebArchivos).values(
          archivos.map((a) => ({
            pedidoId: fila.id,
            tipo: a.tipo,
            nombre: a.nombre,
            mime: a.mime,
            tamano: a.bytes.length,
            datos: Buffer.from(a.bytes).toString("base64"),
            detalle: a.detalle,
          })),
        );
      }
      return { id: fila.id, nuevo: true };
    }
    const [existente] = await tx
      .select({ id: pedidosWeb.id })
      .from(pedidosWeb)
      .where(eq(pedidosWeb.eventoAsistente, asistente?.evento ?? ""))
      .limit(1);
    if (!existente) throw new Error("No se pudo guardar el pedido web.");
    return { id: existente.id, nuevo: false };
  });
  if (guardado.nuevo) avisarPedidoWeb(guardado.id);
  return guardado.id;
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

/** Bytes de archivos de pedidos web guardados en las ultimas 24 h (para el tope diario). */
export async function bytesArchivosUltimoDia(): Promise<number> {
  const [r] = await db
    .select({ total: sql<number>`coalesce(sum(${pedidosWebArchivos.tamano}), 0)` })
    .from(pedidosWebArchivos)
    .where(gte(pedidosWebArchivos.creadoEn, sql`now() - interval '1 day'`));
  return Number(r?.total ?? 0);
}

export type ArchivoPedidoListado = {
  id: number;
  pedidoId: number;
  tipo: TipoArchivoPedido;
  nombre: string;
  mime: string;
  tamano: number;
  detalle: string | null;
};

/** El CUIT de un cliente en 11 digitos: el de la ficha o, si no esta, su documento cuando es CUIT o CUIL. */
const cuitDelCliente = sql<string>`regexp_replace(coalesce(nullif(${clientes.cuit}, ''), case when ${clientes.tipoDocumento} in ('CUIT', 'CUIL') then ${clientes.numeroDocumento} end, ''), '[^0-9]', '', 'g')`;

/**
 * Clientes activos con el CUIT de cada pedido, por CUIT en 11 digitos (`cuitBuscable`). Trae todos, sean del
 * vendedor que sean: el alcance lo aplica `coincidenciaPorCuit` con el usuario.
 */
export async function clientesPorCuit(cuits: readonly (string | null)[]): Promise<Map<string, ClienteDelCuit[]>> {
  const buscados = [...new Set(cuits.map(cuitBuscable).filter((c): c is string => c !== null))];
  const mapa = new Map<string, ClienteDelCuit[]>();
  if (buscados.length === 0) return mapa;
  const filas = await db
    .select({
      cuit: cuitDelCliente,
      id: clientes.id,
      razonSocial: clientes.razonSocial,
      nombreFantasia: clientes.nombreFantasia,
      vendedorId: clientes.vendedorId,
      vendedor: vendedores.nombre,
    })
    .from(clientes)
    .leftJoin(vendedores, eq(vendedores.id, clientes.vendedorId))
    .where(and(eq(clientes.activo, true), inArray(cuitDelCliente, buscados)))
    .orderBy(clientes.razonSocial);
  for (const { cuit, razonSocial, nombreFantasia, ...c } of filas) {
    const nombre = nombreFantasia && nombreFantasia !== razonSocial ? `${nombreFantasia} (${razonSocial})` : razonSocial;
    mapa.set(cuit, [...(mapa.get(cuit) ?? []), { ...c, nombre }]);
  }
  return mapa;
}

/** Archivos de cada pedido (sin el contenido), para la bandeja. */
export async function archivosDePedidos(ids: number[]): Promise<Map<number, ArchivoPedidoListado[]>> {
  const mapa = new Map<number, ArchivoPedidoListado[]>();
  if (ids.length === 0) return mapa;
  const filas = await db
    .select({
      id: pedidosWebArchivos.id,
      pedidoId: pedidosWebArchivos.pedidoId,
      tipo: pedidosWebArchivos.tipo,
      nombre: pedidosWebArchivos.nombre,
      mime: pedidosWebArchivos.mime,
      tamano: pedidosWebArchivos.tamano,
      detalle: pedidosWebArchivos.detalle,
    })
    .from(pedidosWebArchivos)
    .where(inArray(pedidosWebArchivos.pedidoId, ids))
    .orderBy(pedidosWebArchivos.id);
  for (const f of filas) mapa.set(f.pedidoId, [...(mapa.get(f.pedidoId) ?? []), f]);
  return mapa;
}

/** Un archivo con su contenido, para verlo o descargarlo. */
export async function cargarArchivoPedido(id: number): Promise<{ nombre: string; mime: string; datos: Buffer } | null> {
  const [f] = await db
    .select({ nombre: pedidosWebArchivos.nombre, mime: pedidosWebArchivos.mime, datos: pedidosWebArchivos.datos })
    .from(pedidosWebArchivos)
    .where(eq(pedidosWebArchivos.id, id))
    .limit(1);
  return f ? { nombre: f.nombre, mime: f.mime, datos: Buffer.from(f.datos, "base64") } : null;
}
