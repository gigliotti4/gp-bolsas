import "server-only";
import { and, asc, desc, eq, gte, ilike, inArray, lt, notInArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { articulos, clientes, ventasIpn, ventasIpnItems } from "@/db/schema";
import { palabrasDeBusqueda } from "./buscar-texto";
import { rangoDeMes, TIPOS_CUENTA_B, type CuentaIpn } from "./ventas-ipn";

/** Consultas del historial de ventas importado de iPN (`ventas_ipn`). Solo lectura. */

export type FiltrosVentas = {
  q: string;
  tipo: string | null;
  /** "AAAA-MM", inclusive. */
  desde: string | null;
  hasta: string | null;
  cuenta: CuentaIpn | null;
  clienteId: number | null;
};

/** `%palabra%` con los comodines de LIKE escapados. */
function patron(palabra: string): string {
  return `%${palabra.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

function condiciones(f: FiltrosVentas): SQL | undefined {
  const cs: SQL[] = [];
  if (f.tipo) cs.push(eq(ventasIpn.tipo, f.tipo));
  if (f.desde) cs.push(gte(ventasIpn.fecha, rangoDeMes(f.desde).desde));
  if (f.hasta) cs.push(lt(ventasIpn.fecha, rangoDeMes(f.hasta).hasta));
  if (f.cuenta === "B") cs.push(inArray(ventasIpn.tipo, [...TIPOS_CUENTA_B]));
  if (f.cuenta === "A") cs.push(notInArray(ventasIpn.tipo, [...TIPOS_CUENTA_B]));
  if (f.clienteId !== null) cs.push(eq(ventasIpn.clienteId, f.clienteId));
  // Cada palabra tiene que aparecer en algun dato del comprobante o de sus renglones.
  for (const palabra of palabrasDeBusqueda(f.q)) {
    const p = patron(palabra);
    cs.push(
      or(
        ilike(ventasIpn.razonSocial, p),
        ilike(ventasIpn.documento, p),
        ilike(ventasIpn.clienteCodigo, p),
        ilike(ventasIpn.vendedor, p),
        ilike(ventasIpn.observaciones, p),
        ilike(ventasIpn.notaVenta, p),
        sql`cast(${ventasIpn.numero} as text) like ${p}`,
        sql`exists (select 1 from ${ventasIpnItems} where ${ventasIpnItems.ventaId} = ${ventasIpn.id} and (${ventasIpnItems.descripcion} ilike ${p} or ${ventasIpnItems.codigo} ilike ${p}))`,
      )!,
    );
  }
  return cs.length > 0 ? and(...cs) : undefined;
}

export type ResumenListado = { cantidad: number; neto: number; total: number; desde: string | null; hasta: string | null };

export async function listarVentasIpn(f: FiltrosVentas, limite = 300, desdeFila = 0) {
  const where = condiciones(f);
  const [filas, [resumen]] = await Promise.all([
    db
      .select({
        id: ventasIpn.id,
        fecha: ventasIpn.fecha,
        tipo: ventasIpn.tipo,
        puntoVenta: ventasIpn.puntoVenta,
        numero: ventasIpn.numero,
        clienteId: ventasIpn.clienteId,
        razonSocial: ventasIpn.razonSocial,
        cliente: clientes.razonSocial,
        vendedor: ventasIpn.vendedor,
        condicionVenta: ventasIpn.condicionVenta,
        neto: ventasIpn.neto,
        total: ventasIpn.total,
      })
      .from(ventasIpn)
      .leftJoin(clientes, eq(ventasIpn.clienteId, clientes.id))
      .where(where)
      .orderBy(desc(ventasIpn.fecha), desc(ventasIpn.numero), desc(ventasIpn.id))
      .limit(limite)
      .offset(desdeFila),
    db
      .select({
        cantidad: sql<number>`count(*)`.mapWith(Number),
        neto: sql<number>`coalesce(sum(${ventasIpn.neto}), 0)`.mapWith(Number),
        total: sql<number>`coalesce(sum(${ventasIpn.total}), 0)`.mapWith(Number),
        // ::text para que pg y PGlite devuelvan "AAAA-MM-DD" y no un Date.
        desde: sql<string | null>`min(${ventasIpn.fecha})::text`,
        hasta: sql<string | null>`max(${ventasIpn.fecha})::text`,
      })
      .from(ventasIpn)
      .where(where),
  ]);
  return { filas, resumen: resumen as ResumenListado };
}

/** Resumen y ultimos comprobantes de un cliente, para su ficha. */
export async function ventasDeCliente(clienteId: number, ultimas = 8) {
  const filtros: FiltrosVentas = { q: "", tipo: null, desde: null, hasta: null, cuenta: null, clienteId };
  return listarVentasIpn(filtros, ultimas);
}

/** Tipos presentes en el historial, para el filtro. */
export async function tiposDeVentaIpn(): Promise<string[]> {
  const filas = await db.selectDistinct({ tipo: ventasIpn.tipo }).from(ventasIpn).orderBy(asc(ventasIpn.tipo));
  return filas.map((f) => f.tipo);
}

export async function obtenerVentaIpn(id: number) {
  const [venta] = await db
    .select({ v: ventasIpn, cliente: clientes.razonSocial })
    .from(ventasIpn)
    .leftJoin(clientes, eq(ventasIpn.clienteId, clientes.id))
    .where(eq(ventasIpn.id, id))
    .limit(1);
  if (!venta) return null;
  const items = await db
    .select({ i: ventasIpnItems, articuloCodigo: articulos.codigo })
    .from(ventasIpnItems)
    .leftJoin(articulos, eq(ventasIpnItems.articuloId, articulos.id))
    .where(eq(ventasIpnItems.ventaId, id))
    .orderBy(asc(ventasIpnItems.idFila));
  return { ...venta.v, cliente: venta.cliente, items: items.map((x) => ({ ...x.i, articuloCodigo: x.articuloCodigo })) };
}
