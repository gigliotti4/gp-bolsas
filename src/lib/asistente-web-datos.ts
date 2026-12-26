import "server-only";
import { randomBytes } from "node:crypto";
import { and, count, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { asistenteConversaciones, asistenteMensajes, pedidosWeb, type AsistenteConversacion, type AsistenteMensaje } from "@/db/schema";
import type { RolMensajeAsistente } from "./pedidos-web-estados";

/** Charlas del asistente del sitio: la copia de lo que se dijo, para la bandeja. */

export async function crearConversacion(pagina: string | null): Promise<AsistenteConversacion> {
  const [fila] = await db
    .insert(asistenteConversaciones)
    .values({ token: randomBytes(24).toString("base64url"), pagina })
    .returning();
  return fila;
}

export async function conversacionPorToken(token: string): Promise<AsistenteConversacion | null> {
  const [fila] = await db.select().from(asistenteConversaciones).where(eq(asistenteConversaciones.token, token)).limit(1);
  return fila ?? null;
}

export async function guardarSesion(id: number, sesionId: string): Promise<void> {
  await db.update(asistenteConversaciones).set({ sesionId }).where(eq(asistenteConversaciones.id, id));
}

/** Agrega renglones a la charla; si uno es del visitante, suma al tope de mensajes. */
export async function agregarMensajes(id: number, filas: { rol: RolMensajeAsistente; texto: string }[]): Promise<void> {
  const validas = filas.filter((f) => f.texto.trim() !== "");
  if (validas.length === 0) return;
  const delVisitante = validas.filter((f) => f.rol === "visitante").length;
  await db.transaction(async (tx) => {
    await tx.insert(asistenteMensajes).values(validas.map((f) => ({ conversacionId: id, rol: f.rol, texto: f.texto })));
    await tx
      .update(asistenteConversaciones)
      .set({ actualizadoEn: new Date(), mensajes: sql`${asistenteConversaciones.mensajes} + ${delVisitante}` })
      .where(eq(asistenteConversaciones.id, id));
  });
}

export async function cerrarConversacion(id: number, cierre: string): Promise<void> {
  await db.update(asistenteConversaciones).set({ cierre }).where(eq(asistenteConversaciones.id, id));
}

export async function pedidosDeConversacion(id: number): Promise<number> {
  const [r] = await db.select({ n: count() }).from(pedidosWeb).where(eq(pedidosWeb.conversacionId, id));
  return Number(r?.n ?? 0);
}

/** Renglones de varias charlas, agrupados por charla y en orden. */
export async function mensajesDeConversaciones(ids: number[]): Promise<Map<number, AsistenteMensaje[]>> {
  const mapa = new Map<number, AsistenteMensaje[]>();
  if (ids.length === 0) return mapa;
  const filas = await db
    .select()
    .from(asistenteMensajes)
    .where(inArray(asistenteMensajes.conversacionId, ids))
    .orderBy(asistenteMensajes.conversacionId, asistenteMensajes.id);
  for (const f of filas) {
    const lista = mapa.get(f.conversacionId) ?? [];
    lista.push(f);
    mapa.set(f.conversacionId, lista);
  }
  return mapa;
}

export type ConversacionListado = AsistenteConversacion & { pedidos: number };

/** Ultimas charlas con al menos un mensaje del visitante. */
export async function listarConversaciones(limite = 100): Promise<ConversacionListado[]> {
  const pedidos = db
    .select({ conversacionId: pedidosWeb.conversacionId, n: count().as("n") })
    .from(pedidosWeb)
    .groupBy(pedidosWeb.conversacionId)
    .as("pedidos");
  const filas = await db
    .select({ c: asistenteConversaciones, n: pedidos.n })
    .from(asistenteConversaciones)
    .leftJoin(pedidos, eq(pedidos.conversacionId, asistenteConversaciones.id))
    .where(and(sql`${asistenteConversaciones.mensajes} > 0`))
    .orderBy(desc(asistenteConversaciones.actualizadoEn))
    .limit(limite);
  return filas.map((f) => ({ ...f.c, pedidos: Number(f.n ?? 0) }));
}
