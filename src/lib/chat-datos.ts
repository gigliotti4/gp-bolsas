import "server-only";
import { and, desc, eq, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { chatLecturas, chatMensajes, usuarios } from "@/db/schema";
import { ETIQUETA_ROL } from "./auth";
import { MENSAJES_POR_PAGINA, SALA_GENERAL, ordenarConversaciones, type ConversacionChat, type MensajeChat, type PaginaChat, type ResumenChat } from "./chat";
import { ETIQUETA_SECTOR } from "./ot/opciones";

/** Mensajes de una conversacion. Los directos, solo los que van de `yo` al otro o del otro a `yo`: nadie lee los ajenos. */
function deConversacion(yo: number, con: number): SQL | undefined {
  if (con === SALA_GENERAL) return isNull(chatMensajes.paraId);
  return or(
    and(eq(chatMensajes.autorId, yo), eq(chatMensajes.paraId, con)),
    and(eq(chatMensajes.autorId, con), eq(chatMensajes.paraId, yo)),
  );
}

const columnas = {
  id: chatMensajes.id,
  autorId: chatMensajes.autorId,
  autor: usuarios.nombre,
  texto: chatMensajes.texto,
  creadoEn: chatMensajes.creadoEn,
};
const aMensaje = (m: Omit<MensajeChat, "creadoEn"> & { creadoEn: Date }): MensajeChat => ({
  id: m.id,
  autorId: m.autorId,
  autor: m.autor,
  texto: m.texto,
  creadoEn: m.creadoEn.toISOString(),
});

/** Todas las conversaciones del usuario, con el ultimo mensaje y cuantos tiene sin leer. */
export async function resumenChat(yo: number): Promise<ResumenChat> {
  // El ultimo de cada conversacion. Agrupa por posicion: repetir la expresion en el group by lleva otro
  // numero de parametro y Postgres no la reconoce como la misma.
  const idsUltimos = db
    .select({ id: sql<number>`max(${chatMensajes.id})`.as("ultimo_id"), con: sql<number>`case when ${chatMensajes.paraId} is null then 0 when ${chatMensajes.autorId} = ${yo} then ${chatMensajes.paraId} else ${chatMensajes.autorId} end`.as("con") })
    .from(chatMensajes)
    .where(or(isNull(chatMensajes.paraId), eq(chatMensajes.paraId, yo), eq(chatMensajes.autorId, yo)))
    .groupBy(sql`2`)
    .as("ultimos");
  const [gente, ultimos, pendientes] = await Promise.all([
    db.select({ id: usuarios.id, nombre: usuarios.nombre, rol: usuarios.rol, sector: usuarios.sector, activo: usuarios.activo }).from(usuarios),
    db
      .select({ con: idsUltimos.con, ...columnas })
      .from(idsUltimos)
      .innerJoin(chatMensajes, eq(chatMensajes.id, idsUltimos.id))
      .innerJoin(usuarios, eq(usuarios.id, chatMensajes.autorId)),
    // De la sala general, un usuario nuevo no tiene "sin leer" lo que se hablo antes de su alta.
    db
      .select({ con: sql<number>`case when ${chatMensajes.paraId} is null then 0 else ${chatMensajes.autorId} end`.as("con"), n: sql<number>`count(*)::int` })
      .from(chatMensajes)
      .innerJoin(usuarios, eq(usuarios.id, yo))
      .leftJoin(
        chatLecturas,
        and(
          eq(chatLecturas.usuarioId, yo),
          sql`${chatLecturas.con} = case when ${chatMensajes.paraId} is null then 0 else ${chatMensajes.autorId} end`,
        ),
      )
      .where(
        and(
          sql`${chatMensajes.autorId} <> ${yo}`,
          or(eq(chatMensajes.paraId, yo), and(isNull(chatMensajes.paraId), sql`${chatMensajes.creadoEn} >= ${usuarios.creadoEn}`)),
          sql`${chatMensajes.id} > coalesce(${chatLecturas.ultimoId}, 0)`,
        ),
      )
      .groupBy(sql`1`),
  ]);
  const ultimo = new Map(ultimos.map((m) => [Number(m.con), aMensaje(m)]));
  const sinLeer = new Map(pendientes.map((p) => [Number(p.con), Number(p.n)]));
  const directas: ConversacionChat[] = gente
    .filter((u) => u.id !== yo && (u.activo || ultimo.has(u.id)))
    .map((u) => ({
      con: u.id,
      nombre: u.nombre,
      detalle: u.activo ? (u.sector ? ETIQUETA_SECTOR[u.sector] : ETIQUETA_ROL[u.rol]) : "Dado de baja",
      activo: u.activo,
      sinLeer: sinLeer.get(u.id) ?? 0,
      ultimo: ultimo.get(u.id) ?? null,
    }));
  return {
    yo,
    conversaciones: ordenarConversaciones([
      {
        con: SALA_GENERAL,
        nombre: "General",
        detalle: "Todos los usuarios",
        activo: true,
        sinLeer: sinLeer.get(SALA_GENERAL) ?? 0,
        ultimo: ultimo.get(SALA_GENERAL) ?? null,
      },
      ...directas,
    ]),
  };
}

/** Los ultimos mensajes de una conversacion o, con `antes`, la pagina anterior a ese mensaje. */
export async function mensajesDe(yo: number, con: number, antes: number | null): Promise<PaginaChat> {
  const filas = await db
    .select(columnas)
    .from(chatMensajes)
    .innerJoin(usuarios, eq(usuarios.id, chatMensajes.autorId))
    .where(and(deConversacion(yo, con), antes === null ? undefined : lt(chatMensajes.id, antes)))
    .orderBy(desc(chatMensajes.id))
    .limit(MENSAJES_POR_PAGINA + 1);
  return { mensajes: filas.slice(0, MENSAJES_POR_PAGINA).map(aMensaje).reverse(), hayMas: filas.length > MENSAJES_POR_PAGINA };
}

/** Guarda el mensaje; false si el destinatario no existe, esta dado de baja o es uno mismo. */
export async function guardarMensaje(yo: number, con: number, texto: string): Promise<boolean> {
  if (con === yo) return false;
  if (con !== SALA_GENERAL) {
    const [otro] = await db.select({ activo: usuarios.activo }).from(usuarios).where(eq(usuarios.id, con));
    if (!otro?.activo) return false;
  }
  await db.insert(chatMensajes).values({ autorId: yo, paraId: con === SALA_GENERAL ? null : con, texto });
  return true;
}

/** Marca leido hasta el ultimo mensaje de la conversacion que no pase de `hasta`. Nunca retrocede. */
export async function marcarLeidoHasta(yo: number, con: number, hasta: number): Promise<void> {
  const [m] = await db
    .select({ id: chatMensajes.id })
    .from(chatMensajes)
    .where(and(deConversacion(yo, con), sql`${chatMensajes.id} <= ${hasta}`))
    .orderBy(desc(chatMensajes.id))
    .limit(1);
  if (!m) return;
  await db
    .insert(chatLecturas)
    .values({ usuarioId: yo, con, ultimoId: m.id })
    .onConflictDoUpdate({
      target: [chatLecturas.usuarioId, chatLecturas.con],
      set: { ultimoId: sql`greatest(${chatLecturas.ultimoId}, excluded.ultimo_id)` },
    });
}
