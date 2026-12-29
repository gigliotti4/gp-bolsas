import "server-only";
import { and, eq, gte } from "drizzle-orm";
import { db } from "@/db";
import { chatArchivos, chatLecturas, chatMensajes, ordenesTrabajo, otEtapas, otNotas, pedidosWeb, usuarios } from "@/db/schema";
import { EN_LINEA_MS, SALA_GENERAL, textoDeMensaje } from "./chat";
import { vistoHaceMs } from "./chat-datos";
import { notificacionMensaje, notificacionNota, notificacionPedido } from "./push";
import { enSegundoPlano, enviarPush, usuariosConPush } from "./push-datos";

/** Cuanto se espera a que lea el mensaje quien tiene el sistema a la vista antes de avisarle al celular. */
const ESPERA_LECTURA_MS = 6_000;

/** Mensaje del chat: al otro o, en General, a todos los demas que no lo silenciaron. */
export function avisarMensaje(mensajeId: number) {
  enSegundoPlano(async () => {
    const [m] = await db
      .select({ autorId: chatMensajes.autorId, autor: usuarios.nombre, paraId: chatMensajes.paraId, texto: chatMensajes.texto, nombre: chatArchivos.nombre, mime: chatArchivos.mime })
      .from(chatMensajes)
      .innerJoin(usuarios, eq(usuarios.id, chatMensajes.autorId))
      .leftJoin(chatArchivos, eq(chatArchivos.mensajeId, chatMensajes.id))
      .where(eq(chatMensajes.id, mensajeId));
    if (!m) return;
    const general = m.paraId === null;
    const con = general ? SALA_GENERAL : m.autorId;
    const texto = textoDeMensaje({ texto: m.texto, archivo: m.nombre === null ? null : { id: 0, nombre: m.nombre, mime: m.mime ?? "", tamano: 0 } });
    const gente = await usuariosConPush(m.paraId === null ? { soloGeneral: true } : { ids: [m.paraId] });
    await Promise.all(
      gente
        .filter((u) => u.id !== m.autorId)
        .map(async (u) => {
          // Si esta mirando el sistema, puede que lo lea ahi: solo se avisa si no lo leyo.
          if (vistoHaceMs(u.id) < EN_LINEA_MS) {
            await new Promise((listo) => setTimeout(listo, ESPERA_LECTURA_MS));
            const [leido] = await db
              .select({ id: chatLecturas.ultimoId })
              .from(chatLecturas)
              .where(and(eq(chatLecturas.usuarioId, u.id), eq(chatLecturas.con, con), gte(chatLecturas.ultimoId, mensajeId)));
            if (leido) return;
          }
          await enviarPush(u.id, notificacionMensaje({ autor: m.autor, texto }, con, u), { soloGeneral: general });
        }),
    );
  });
}

/** Pedido web nuevo (cotizador o Gepé): a quienes ven los presupuestos, como la campanita. */
export function avisarPedidoWeb(pedidoId: number) {
  enSegundoPlano(async () => {
    const [p] = await db
      .select({ id: pedidosWeb.id, origen: pedidosWeb.origen, nombre: pedidosWeb.nombre, empresa: pedidosWeb.empresa, resumen: pedidosWeb.resumen, subtotal: pedidosWeb.subtotal })
      .from(pedidosWeb)
      .where(eq(pedidosWeb.id, pedidoId));
    if (!p) return;
    const n = notificacionPedido({ ...p, cliente: null });
    const gente = (await usuariosConPush()).filter((u) => u.permisos.includes("presupuestos.ver"));
    await Promise.all(gente.map((u) => enviarPush(u.id, n)));
  });
}

/** Nota nueva en una OT: a quien creo la OT y a los que ya escribieron notas en ella. */
export function avisarNotaOt(notaId: number) {
  enSegundoPlano(async () => {
    const [n] = await db
      .select({ autorId: otNotas.autorId, autor: usuarios.nombre, texto: otNotas.texto, ordenId: ordenesTrabajo.id, numero: ordenesTrabajo.numero, creadoPor: ordenesTrabajo.creadoPor })
      .from(otNotas)
      .innerJoin(usuarios, eq(usuarios.id, otNotas.autorId))
      .innerJoin(ordenesTrabajo, eq(ordenesTrabajo.id, otNotas.ordenId))
      .where(eq(otNotas.id, notaId));
    if (!n) return;
    const [autores, etapas] = await Promise.all([
      db.selectDistinct({ id: otNotas.autorId }).from(otNotas).where(eq(otNotas.ordenId, n.ordenId)),
      db.select({ id: otEtapas.id, sector: otEtapas.sector }).from(otEtapas).where(eq(otEtapas.ordenId, n.ordenId)).orderBy(otEtapas.orden),
    ]);
    const ids = [...new Set([n.creadoPor, ...autores.map((a) => a.id)])].filter((id) => id !== n.autorId);
    if (ids.length === 0) return;
    const ot = { id: n.ordenId, numero: n.numero, etapas };
    await Promise.all(
      (await usuariosConPush({ ids })).map(async (u) => {
        const aviso = notificacionNota(ot, n, u);
        if (aviso) await enviarPush(u.id, aviso);
      }),
    );
  });
}
