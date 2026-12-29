import "server-only";
import { and, desc, eq, inArray, notInArray } from "drizzle-orm";
import { after } from "next/server";
import { sendNotification } from "web-push";
import { db } from "@/db";
import { pushSuscripciones, usuarios } from "@/db/schema";
import { permisosEfectivos } from "./permisos";
import { MAX_DISPOSITIVOS, type EstadoDispositivo, type NotificacionPush, type SuscripcionPush } from "./push";

/** Cookie con el dispositivo que recibe notificaciones: al cerrar sesion deja de recibirlas. */
export const COOKIE_PUSH = "gp_push";
/** Un celular apagado las recibe al volver, si no paso mas de esto. */
const VIGENCIA_S = 24 * 60 * 60;

/** Claves VAPID del servidor (README "Notificaciones al celular"); sin ellas, el push esta apagado. */
function claves() {
  const publicKey = process.env.PUSH_CLAVE_PUBLICA;
  const privateKey = process.env.PUSH_CLAVE_PRIVADA;
  return publicKey && privateKey ? { subject: "https://sistema.gpbolsas.com.ar", publicKey, privateKey } : null;
}

export async function estadoDispositivo(usuarioId: number, endpoint: string | null): Promise<EstadoDispositivo> {
  const clave = claves()?.publicKey ?? null;
  if (clave === null || endpoint === null) return { clave, activo: false, general: true };
  // El dispositivo quedo a nombre de otro usuario: ahora lo usa este, el otro no recibe mas nada ahi.
  await soltarSiEsDeOtro(endpoint, usuarioId);
  const [s] = await db.select({ general: pushSuscripciones.general }).from(pushSuscripciones).where(eq(pushSuscripciones.endpoint, endpoint)).limit(1);
  return { clave, activo: s !== undefined, general: s?.general ?? true };
}

export async function guardarDispositivo(usuarioId: number, s: SuscripcionPush, general: boolean): Promise<boolean> {
  if (!claves()) return false;
  await db
    .insert(pushSuscripciones)
    .values({ usuarioId, ...s, general })
    .onConflictDoUpdate({ target: pushSuscripciones.endpoint, set: { usuarioId, p256dh: s.p256dh, auth: s.auth, general } });
  const vigentes = db
    .select({ id: pushSuscripciones.id })
    .from(pushSuscripciones)
    .where(eq(pushSuscripciones.usuarioId, usuarioId))
    .orderBy(desc(pushSuscripciones.id))
    .limit(MAX_DISPOSITIVOS);
  await db.delete(pushSuscripciones).where(and(eq(pushSuscripciones.usuarioId, usuarioId), notInArray(pushSuscripciones.id, vigentes)));
  return true;
}

export async function quitarDispositivo(endpoint: string): Promise<void> {
  await db.delete(pushSuscripciones).where(eq(pushSuscripciones.endpoint, endpoint));
}

export async function soltarSiEsDeOtro(endpoint: string, usuarioId: number): Promise<void> {
  const [s] = await db.select({ usuarioId: pushSuscripciones.usuarioId }).from(pushSuscripciones).where(eq(pushSuscripciones.endpoint, endpoint)).limit(1);
  if (s && s.usuarioId !== usuarioId) await quitarDispositivo(endpoint);
}

/** Usuarios activos con algun dispositivo, con sus permisos efectivos. */
export async function usuariosConPush(filtro: { ids?: number[]; soloGeneral?: boolean } = {}) {
  if (!claves()) return [];
  const filas = await db
    .selectDistinct({ id: usuarios.id, rol: usuarios.rol, sector: usuarios.sector, permisos: usuarios.permisos })
    .from(usuarios)
    .innerJoin(pushSuscripciones, eq(pushSuscripciones.usuarioId, usuarios.id))
    .where(
      and(
        eq(usuarios.activo, true),
        filtro.ids ? inArray(usuarios.id, filtro.ids) : undefined,
        filtro.soloGeneral ? eq(pushSuscripciones.general, true) : undefined,
      ),
    );
  return filas.map((u) => ({ id: u.id, sector: u.sector, permisos: permisosEfectivos(u.rol, u.permisos) }));
}

/** Manda la notificacion a los dispositivos del usuario (o a uno) y devuelve a cuantos salio. No falla: lo que no sale queda en el log. */
export async function enviarPush(usuarioId: number, n: NotificacionPush, a: { soloGeneral?: boolean; endpoint?: string } = {}): Promise<number> {
  const vapidDetails = claves();
  if (!vapidDetails) return 0;
  const dispositivos = await db
    .select()
    .from(pushSuscripciones)
    .where(and(eq(pushSuscripciones.usuarioId, usuarioId), a.soloGeneral ? eq(pushSuscripciones.general, true) : undefined, a.endpoint ? eq(pushSuscripciones.endpoint, a.endpoint) : undefined));
  const salieron = await Promise.all(
    dispositivos.map(async (d) => {
      try {
        await sendNotification({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify(n), {
          vapidDetails,
          TTL: VIGENCIA_S,
          urgency: "high",
          timeout: 10_000,
        });
        return true;
      } catch (e) {
        const estado = (e as { statusCode?: number }).statusCode;
        // Desinstalo la app o saco el permiso: ese dispositivo no existe mas.
        if (estado === 404 || estado === 410) await quitarDispositivo(d.endpoint);
        else console.error(`push: no salio (usuario ${usuarioId}, ${new URL(d.endpoint).hostname}, ${estado ?? (e as Error).message})`);
        return false;
      }
    }),
  );
  return salieron.filter(Boolean).length;
}

/** Corre despues de responder: guardar un mensaje no espera a Google ni a Apple, y un push que falla no lo rompe. */
export function enSegundoPlano(tarea: () => Promise<void>) {
  if (!claves()) return;
  const segura = () => tarea().catch((e) => console.error("push", e));
  try {
    after(segura);
  } catch {
    // Fuera de un pedido (la respuesta en vivo de Gepé ya empezo): el servidor es un proceso que sigue vivo.
    void segura();
  }
}
