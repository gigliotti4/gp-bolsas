import { NextResponse, type NextRequest } from "next/server";
import { herramientasAsistente } from "@/lib/asistente-herramientas";
import { asistenteDisponible, correrTurno, crearSesion, type AccionTurno } from "@/lib/asistente-sesion";
import {
  CONTACTO_GP,
  MAX_MENSAJES_CONVERSACION,
  MENSAJE_FIN,
  cierreDe,
  pedidoAsistenteSchema,
  type SalidaAsistente,
} from "@/lib/asistente-web";
import {
  agregarMensajes,
  cerrarConversacion,
  conversacionPorToken,
  crearConversacion,
  guardarSesion,
} from "@/lib/asistente-web-datos";
import { LimitePorClave, origenesPermitidos } from "@/lib/limite-pedidos";
import type { AsistenteConversacion } from "@/db/schema";

/**
 * Asistente virtual del sitio (publico, sin sesion; el proxy lo deja pasar).
 * POST con un mensaje del visitante (o su respuesta a un resumen de pedido): contesta
 * un stream text/event-stream con lo que va diciendo el agente. Los origenes son los
 * del cotizador web (COTIZADOR_WEB_ORIGENES). Se apaga con ASISTENTE_WEB_ACTIVO=0.
 */

const TAMANIO_MAXIMO = 4 * 1024;
const limiteMensajes = new LimitePorClave(40, 10 * 60 * 1000);
const limiteCharlas = new LimitePorClave(8, 60 * 60 * 1000);
/** Charlas nuevas por dia entre todos los visitantes: frena un abuso repartido en muchas IP. */
const limiteCharlasDia = new LimitePorClave(300, 24 * 60 * 60 * 1000);
const limiteGuardar = new LimitePorClave(5, 60 * 60 * 1000);
/** Charlas con una respuesta en curso (una a la vez por charla). */
const enCurso = new Set<number>();

const SIN_SERVICIO = `El asistente no está disponible ahora. Escribinos por WhatsApp al ${CONTACTO_GP.whatsapp}.`;

function encabezadosCors(origen: string | null): Record<string, string> {
  const permitidos = origenesPermitidos(process.env.COTIZADOR_WEB_ORIGENES);
  if (!origen || !permitidos.has(origen)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origen,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function responder(origen: string | null, cuerpo: unknown, status: number) {
  return NextResponse.json(cuerpo, { status, headers: { ...encabezadosCors(origen), "Cache-Control": "no-store" } });
}

function ipDe(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "sin-ip";
}

export async function OPTIONS(request: NextRequest) {
  return new NextResponse(null, { status: 204, headers: encabezadosCors(request.headers.get("origin")) });
}

export async function POST(request: NextRequest) {
  const origen = request.headers.get("origin");
  if (origen && !origenesPermitidos(process.env.COTIZADOR_WEB_ORIGENES).has(origen)) {
    return responder(origen, { error: "Origen no permitido." }, 403);
  }
  if (!asistenteDisponible()) return responder(origen, { error: SIN_SERVICIO }, 503);
  const ip = ipDe(request);
  if (!limiteMensajes.permitir(ip)) {
    return responder(origen, { error: "Demasiados mensajes seguidos. Probá en unos minutos." }, 429);
  }

  const texto = await request.text();
  if (texto.length > TAMANIO_MAXIMO) return responder(origen, { error: "El mensaje es muy largo." }, 413);
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return responder(origen, { error: "No se pudo leer el mensaje." }, 400);
  }
  const r = pedidoAsistenteSchema.safeParse(crudo);
  if (!r.success) return responder(origen, { error: r.error.issues[0]?.message ?? "Mensaje inválido." }, 422);
  const body = r.data;

  // Bot: se contesta como si nada, sin gastar.
  if (body.sitio && body.sitio.trim() !== "") {
    return flujo(origen, async (emitir) => {
      emitir({ t: "mensaje", id: "fin", v: "¡Gracias por escribirnos!" });
      emitir({ t: "fin", motivo: "fin" });
    });
  }

  let conversacion: AsistenteConversacion | null = body.conversacion ? await conversacionPorToken(body.conversacion) : null;
  if (conversacion?.cierre) conversacion = null;
  if (!conversacion) {
    if (body.confirmar) return responder(origen, { error: "Esta charla terminó. Empezá una nueva.", reiniciar: true }, 409);
    if (!limiteCharlas.permitir(ip) || !limiteCharlasDia.permitir("todas")) {
      return responder(origen, { error: `Hay muchas consultas ahora. Escribinos por WhatsApp al ${CONTACTO_GP.whatsapp}.` }, 429);
    }
    conversacion = await crearConversacion(body.pagina ?? null);
  }
  if (body.mensaje && conversacion.mensajes >= MAX_MENSAJES_CONVERSACION) {
    return responder(
      origen,
      { error: `Llegamos al límite de mensajes de esta charla. Seguimos por WhatsApp al ${CONTACTO_GP.whatsapp}.` },
      429,
    );
  }
  if (enCurso.has(conversacion.id)) return responder(origen, { error: "Esperá la respuesta anterior." }, 409);

  const conv = conversacion;
  const accion: AccionTurno = body.confirmar
    ? { tipo: "confirmar", evento: body.confirmar.evento, aceptar: body.confirmar.aceptar }
    : { tipo: "mensaje", texto: body.mensaje ?? "" };

  enCurso.add(conv.id);
  return flujo(origen, async (emitir) => {
    try {
      emitir({ t: "conversacion", v: conv.token });
      let sesionId = conv.sesionId;
      if (!sesionId) {
        sesionId = await crearSesion(conv.id);
        await guardarSesion(conv.id, sesionId);
      }
      await agregarMensajes(conv.id, [
        accion.tipo === "mensaje"
          ? { rol: "visitante", texto: accion.texto }
          : { rol: "sistema", texto: accion.aceptar ? "El visitante confirmó el resumen del pedido." : "El visitante pidió corregir el pedido." },
      ]);

      const vistos: { rol: "sistema"; texto: string }[] = [];
      const resultado = await correrTurno({
        sesionId,
        accion,
        herramientas: herramientasAsistente({ conversacionId: conv.id, permitirGuardar: () => limiteGuardar.permitir(ip) }),
        emitir: (s) => {
          if (s.t === "opciones") {
            vistos.push({ rol: "sistema", texto: `Botones: ${[...s.v, ...(s.otra ? [s.otra] : [])].join(" | ")}` });
          }
          if (s.t === "confirmar") {
            vistos.push({ rol: "sistema", texto: `Resumen para confirmar: ${s.resumen.bolsa.replace(/\.$/, "")} · ${s.resumen.nombre}, ${s.resumen.telefono}.` });
          }
          emitir(s);
        },
      });

      const aviso = resultado.error ?? MENSAJE_FIN[resultado.fin];
      await agregarMensajes(conv.id, [
        ...resultado.mensajes.map((m) => ({ rol: "asistente" as const, texto: m })),
        ...vistos,
        ...(aviso ? [{ rol: "sistema" as const, texto: `${resultado.fin}: ${aviso}` }] : []),
      ]);
      const cierre = cierreDe(resultado.fin);
      if (cierre) await cerrarConversacion(conv.id, cierre);
      if (aviso) emitir({ t: "error", v: aviso, reiniciar: !!cierre });
      emitir({ t: "fin", motivo: resultado.fin });
    } catch (e) {
      console.error("asistente-web", e);
      await agregarMensajes(conv.id, [{ rol: "sistema", texto: "error: falló la respuesta." }]).catch(() => undefined);
      emitir({ t: "error", v: MENSAJE_FIN.error ?? SIN_SERVICIO });
      emitir({ t: "fin", motivo: "error" });
    } finally {
      enCurso.delete(conv.id);
    }
  });
}

/**
 * Respuesta text/event-stream: una linea `data:` por cosa. El trabajo sigue aunque el
 * navegador se vaya (lo que se escribe despues se descarta). `no-transform` evita que
 * se comprima en el camino y llegue todo junto al final.
 */
function flujo(origen: string | null, trabajo: (emitir: (s: SalidaAsistente) => void) => Promise<void>) {
  const codificador = new TextEncoder();
  let abierto = true;
  let latido: ReturnType<typeof setInterval> | undefined;
  const cuerpo = new ReadableStream<Uint8Array>({
    start(controller) {
      const escribir = (t: string) => {
        if (!abierto) return;
        try {
          controller.enqueue(codificador.encode(t));
        } catch {
          abierto = false;
        }
      };
      latido = setInterval(() => escribir(": sigo\n\n"), 15_000);
      void trabajo((s) => escribir(`data: ${JSON.stringify(s)}\n\n`)).finally(() => {
        clearInterval(latido);
        if (abierto) {
          abierto = false;
          try {
            controller.close();
          } catch {
            // ya cerrado
          }
        }
      });
    },
    cancel() {
      abierto = false;
      clearInterval(latido);
    },
  });
  return new Response(cuerpo, {
    headers: {
      ...encabezadosCors(origen),
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
