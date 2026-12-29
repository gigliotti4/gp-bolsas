import "server-only";
import { and, desc, eq, inArray, isNull, lt, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { chatArchivos, chatLecturas, chatMensajes, chatReacciones, usuarios } from "@/db/schema";
import { ETIQUETA_ROL } from "./auth";
import { ESCRIBIENDO_MS, MENSAJES_POR_PAGINA, SALA_GENERAL, ordenarConversaciones, type ConversacionChat, type MensajeChat, type PaginaChat, type ReaccionChat, type ResumenChat } from "./chat";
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
  archivoId: chatArchivos.id,
  archivoNombre: chatArchivos.nombre,
  archivoMime: chatArchivos.mime,
  archivoTamano: chatArchivos.tamano,
};
type FilaMensaje = Omit<MensajeChat, "creadoEn" | "archivo" | "reacciones"> & {
  creadoEn: Date;
  archivoId: number | null;
  archivoNombre: string | null;
  archivoMime: string | null;
  archivoTamano: number | null;
};
const aMensaje = (m: FilaMensaje): MensajeChat => ({
  id: m.id,
  autorId: m.autorId,
  autor: m.autor,
  texto: m.texto,
  creadoEn: m.creadoEn.toISOString(),
  archivo: m.archivoId === null ? null : { id: m.archivoId, nombre: m.archivoNombre ?? "archivo", mime: m.archivoMime ?? "", tamano: m.archivoTamano ?? 0 },
  reacciones: [],
});

/** Reacciones de varios mensajes, por mensaje, en el orden en que se pusieron. */
async function reaccionesDe(ids: number[]): Promise<Map<number, ReaccionChat[]>> {
  const porMensaje = new Map<number, ReaccionChat[]>();
  if (ids.length === 0) return porMensaje;
  const filas = await db
    .select({ mensajeId: chatReacciones.mensajeId, emoji: chatReacciones.emoji, usuarioId: chatReacciones.usuarioId, nombre: usuarios.nombre })
    .from(chatReacciones)
    .innerJoin(usuarios, eq(usuarios.id, chatReacciones.usuarioId))
    .where(inArray(chatReacciones.mensajeId, ids))
    .orderBy(chatReacciones.creadoEn);
  for (const f of filas) {
    const lista = porMensaje.get(f.mensajeId) ?? [];
    lista.push({ emoji: f.emoji, usuarioId: f.usuarioId, nombre: f.nombre });
    porMensaje.set(f.mensajeId, lista);
  }
  return porMensaje;
}

/**
 * Ultima vez que cada usuario tuvo el sistema a la vista (ms). Vive en la memoria del
 * servidor (hay un solo proceso): si se reinicia, nadie figura en linea hasta su
 * proxima consulta, unos segundos despues.
 */
const presencias = ((globalThis as { __chatPresencia?: Map<number, number> }).__chatPresencia ??= new Map<number, number>());

/** Lo llama `GET /api/chat` cuando la pestaña esta a la vista. */
export function marcarPresencia(yo: number) {
  presencias.set(yo, Date.now());
}

/** Hace cuanto tuvo el sistema a la vista (ms); Infinity si no se sabe. */
export function vistoHaceMs(id: number): number {
  return Date.now() - (presencias.get(id) ?? -Infinity);
}

/** Quien esta escribiendo y donde: clave "autor:conversacion" (0 = General). Tambien en memoria. */
const escribiendo = ((globalThis as { __chatEscribiendo?: Map<string, { ms: number; nombre: string }> }).__chatEscribiendo ??= new Map());

export function marcarEscribiendo(yo: number, nombre: string, con: number) {
  escribiendo.set(`${yo}:${con}`, { ms: Date.now(), nombre });
}

/** Nombres de los que escriben en la conversacion que mira `yo`: en un directo, el otro escribiendole a el. */
function escribiendoEn(yo: number, con: number): string[] {
  const limite = Date.now() - ESCRIBIENDO_MS;
  const nombres: string[] = [];
  for (const [clave, e] of escribiendo) {
    if (e.ms < limite) {
      escribiendo.delete(clave);
      continue;
    }
    const [autor, donde] = clave.split(":").map(Number);
    if (con === SALA_GENERAL ? donde === SALA_GENERAL && autor !== yo : autor === con && donde === yo) nombres.push(e.nombre);
  }
  return nombres;
}

const vistoEnDe = (id: number): string | null => {
  const ms = presencias.get(id);
  return ms === undefined ? null : new Date(ms).toISOString();
};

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
      .innerJoin(usuarios, eq(usuarios.id, chatMensajes.autorId))
      .leftJoin(chatArchivos, eq(chatArchivos.mensajeId, chatMensajes.id)),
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
      vistoEn: u.activo ? vistoEnDe(u.id) : null,
    }));
  return {
    yo,
    ahora: new Date().toISOString(),
    conversaciones: ordenarConversaciones([
      {
        con: SALA_GENERAL,
        nombre: "General",
        detalle: "Todos los usuarios",
        activo: true,
        sinLeer: sinLeer.get(SALA_GENERAL) ?? 0,
        ultimo: ultimo.get(SALA_GENERAL) ?? null,
        vistoEn: null,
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
    .leftJoin(chatArchivos, eq(chatArchivos.mensajeId, chatMensajes.id))
    .where(and(deConversacion(yo, con), antes === null ? undefined : lt(chatMensajes.id, antes)))
    .orderBy(desc(chatMensajes.id))
    .limit(MENSAJES_POR_PAGINA + 1);
  const reacciones = await reaccionesDe(filas.map((f) => f.id));
  const mensajes = filas
    .slice(0, MENSAJES_POR_PAGINA)
    .map((f) => ({ ...aMensaje(f), reacciones: reacciones.get(f.id) ?? [] }))
    .reverse();
  return { mensajes, hayMas: filas.length > MENSAJES_POR_PAGINA, leidos: await leidosDe(yo, con, mensajes), escribiendo: escribiendoEn(yo, con) };
}

/**
 * Mis mensajes de la lista que ya se leyeron (el visto azul). En un directo, los que no
 * pasan de hasta donde leyo el otro. En General, los que leyeron todos los demas usuarios
 * activos que ya existian cuando se mando el mensaje.
 */
async function leidosDe(yo: number, con: number, mensajes: MensajeChat[]): Promise<number[]> {
  const mios = mensajes.filter((m) => m.autorId === yo).map((m) => m.id);
  if (mios.length === 0) return [];
  if (con !== SALA_GENERAL) {
    const [l] = await db
      .select({ ultimoId: chatLecturas.ultimoId })
      .from(chatLecturas)
      .where(and(eq(chatLecturas.usuarioId, con), eq(chatLecturas.con, yo)));
    return l ? mios.filter((id) => id <= l.ultimoId) : [];
  }
  const filas = await db
    .select({ id: chatMensajes.id })
    .from(chatMensajes)
    .where(
      and(
        inArray(chatMensajes.id, mios),
        sql`not exists (
          select 1 from ${usuarios} u
          left join ${chatLecturas} l on l.usuario_id = u.id and l.con = ${SALA_GENERAL}
          where u.activo and u.id <> ${chatMensajes.autorId} and u.creado_en <= ${chatMensajes.creadoEn}
            and coalesce(l.ultimo_id, 0) < ${chatMensajes.id}
        )`,
      ),
    );
  return filas.map((f) => f.id);
}

export type ArchivoNuevoChat = { nombre: string; mime: string; tamano: number; datos: string };

/** Guarda el mensaje (y su archivo) y devuelve su id; null si el destinatario no existe, esta dado de baja o es uno mismo. */
export async function guardarMensaje(yo: number, con: number, texto: string, archivo?: ArchivoNuevoChat): Promise<number | null> {
  if (con === yo) return null;
  if (con !== SALA_GENERAL) {
    const [otro] = await db.select({ activo: usuarios.activo }).from(usuarios).where(eq(usuarios.id, con));
    if (!otro?.activo) return null;
  }
  const id = await db.transaction(async (tx) => {
    const [m] = await tx
      .insert(chatMensajes)
      .values({ autorId: yo, paraId: con === SALA_GENERAL ? null : con, texto })
      .returning({ id: chatMensajes.id });
    if (archivo) await tx.insert(chatArchivos).values({ mensajeId: m.id, ...archivo });
    return m.id;
  });
  escribiendo.delete(`${yo}:${con}`);
  return id;
}

/** El archivo, solo si `yo` puede ver su mensaje: el de General, cualquiera; un directo, los dos que hablan. */
export async function archivoDeChat(yo: number, id: number) {
  const [a] = await db
    .select({ nombre: chatArchivos.nombre, mime: chatArchivos.mime, datos: chatArchivos.datos })
    .from(chatArchivos)
    .innerJoin(chatMensajes, eq(chatMensajes.id, chatArchivos.mensajeId))
    .where(and(eq(chatArchivos.id, id), or(isNull(chatMensajes.paraId), eq(chatMensajes.paraId, yo), eq(chatMensajes.autorId, yo))));
  return a ?? null;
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

/**
 * Pone, cambia o saca (`emoji` null) la reaccion de `yo` a un mensaje que puede ver.
 * Devuelve las reacciones del mensaje como quedaron; null si no lo puede ver.
 */
export async function reaccionarMensaje(yo: number, mensajeId: number, emoji: string | null): Promise<ReaccionChat[] | null> {
  const [m] = await db
    .select({ id: chatMensajes.id })
    .from(chatMensajes)
    .where(and(eq(chatMensajes.id, mensajeId), or(isNull(chatMensajes.paraId), eq(chatMensajes.paraId, yo), eq(chatMensajes.autorId, yo))));
  if (!m) return null;
  if (emoji === null) {
    await db.delete(chatReacciones).where(and(eq(chatReacciones.mensajeId, mensajeId), eq(chatReacciones.usuarioId, yo)));
  } else {
    await db
      .insert(chatReacciones)
      .values({ mensajeId, usuarioId: yo, emoji })
      .onConflictDoUpdate({ target: [chatReacciones.mensajeId, chatReacciones.usuarioId], set: { emoji, creadoEn: new Date() } });
  }
  return (await reaccionesDe([mensajeId])).get(mensajeId) ?? [];
}
