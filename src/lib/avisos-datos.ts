import "server-only";
import { and, asc, eq, gt, max, sql } from "drizzle-orm";
import { db } from "@/db";
import { pedidosWeb } from "@/db/schema";
import { MAX_AVISOS, type RespuestaAvisos } from "./avisos";

/**
 * Lo que pregunta la campanita: el ultimo id, cuantos hay sin atender y, si se pasa `desde`,
 * los pedidos sin atender posteriores (la primera consulta, sin `desde`, no avisa nada viejo).
 */
export async function avisosDesde(desde: number | null): Promise<RespuestaAvisos> {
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
          })
          .from(pedidosWeb)
          .where(and(gt(pedidosWeb.id, desde), eq(pedidosWeb.estado, "nuevo")))
          .orderBy(asc(pedidosWeb.id))
          .limit(MAX_AVISOS);
  return {
    ultimoId: Number(totales?.ultimoId ?? 0),
    sinAtender: Number(totales?.sinAtender ?? 0),
    pedidos: pedidos.map((p) => ({ ...p, origen: p.origen === "asistente" ? "asistente" : "cotizador" })),
  };
}
