import "server-only";
import { and, asc, eq, gt, max, sql } from "drizzle-orm";
import { db } from "@/db";
import { pedidosWeb } from "@/db/schema";
import { MAX_AVISOS, type RespuestaAvisos } from "./avisos";
import { coincidenciaPorCuit, textoCoincidencia } from "./cliente-de-pedido";
import { clientesPorCuit } from "./pedidos-web";

/**
 * Lo que pregunta la campanita: el ultimo id, cuantos hay sin atender y, si se pasa `desde`,
 * los pedidos sin atender posteriores (la primera consulta, sin `desde`, no avisa nada viejo).
 * `alAlcance` es `clienteAlAlcance` del usuario: de un cliente ajeno dice solo de que vendedor es.
 */
export async function avisosDesde(desde: number | null, alAlcance: (vendedorId: number | null) => boolean): Promise<RespuestaAvisos> {
  const [totales] = await db
    .select({
      ultimoId: max(pedidosWeb.id),
      sinAtender: sql<number>`count(*) filter (where ${pedidosWeb.estado} = 'nuevo')`,
    })
    .from(pedidosWeb);
  const pedidos =
    desde === null
      ? []
      : await db
          .select({
            id: pedidosWeb.id,
            origen: pedidosWeb.origen,
            nombre: pedidosWeb.nombre,
            empresa: pedidosWeb.empresa,
            resumen: pedidosWeb.resumen,
            subtotal: pedidosWeb.subtotal,
            cuit: pedidosWeb.cuit,
          })
          .from(pedidosWeb)
          .where(and(gt(pedidosWeb.id, desde), eq(pedidosWeb.estado, "nuevo")))
          .orderBy(asc(pedidosWeb.id))
          .limit(MAX_AVISOS);
  const porCuit = await clientesPorCuit(pedidos.map((p) => p.cuit));
  return {
    ultimoId: Number(totales?.ultimoId ?? 0),
    sinAtender: Number(totales?.sinAtender ?? 0),
    pedidos: pedidos.map(({ cuit, ...p }) => ({
      ...p,
      origen: p.origen === "asistente" ? "asistente" : "cotizador",
      cliente: textoCoincidencia(coincidenciaPorCuit(cuit, porCuit, alAlcance)),
    })),
  };
}
