import { NextResponse, type NextRequest } from "next/server";
import { leerArchivosPedido, MAX_BYTES_ARCHIVOS_DIA, TAMANIO_MAXIMO_CON_ARCHIVOS, type ArchivoPedido } from "@/lib/archivos-pedido";
import { cotizarPedido, pedidoWebSchema } from "@/lib/cotizador-web";
import { LimitePorClave, origenesPermitidos } from "@/lib/limite-pedidos";
import { contextoCotizacion } from "@/lib/parametros";
import { bytesArchivosUltimoDia, guardarPedidoWeb } from "@/lib/pedidos-web";
import { PricingError } from "@/lib/pricing/types";

/**
 * Cotizador del sitio web (publico, sin sesion; el proxy lo deja pasar).
 * POST con el pedido: devuelve el precio estimado. Si trae `contacto`, ademas
 * guarda el pedido en la bandeja "Pedidos web" de Presupuestos, con los `archivos`
 * que mande (el logo y la vista previa de la bolsa con el logo).
 * Solo responde el precio final: nunca tarifas, margen ni desglose.
 */

/** Tope de un pedido sin archivos (con archivos, `TAMANIO_MAXIMO_CON_ARCHIVOS`). */
const TAMANIO_MAXIMO = 8 * 1024;
/** Cotizaciones (mover un campo recalcula) y pedidos guardados, por IP. */
const limiteCotizar = new LimitePorClave(120, 10 * 60 * 1000);
const limiteGuardar = new LimitePorClave(5, 60 * 60 * 1000);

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

function responder(origen: string | null, cuerpo: unknown, status = 200) {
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
  // Desde un navegador solo se aceptan los origenes del sitio.
  if (origen && !origenesPermitidos(process.env.COTIZADOR_WEB_ORIGENES).has(origen)) {
    return responder(origen, { error: "Origen no permitido." }, 403);
  }
  const ip = ipDe(request);
  if (!limiteCotizar.permitir(ip)) {
    return responder(origen, { error: "Demasiadas consultas seguidas. Probá en unos minutos." }, 429);
  }

  const largo = Number(request.headers.get("content-length") ?? 0);
  if (largo > TAMANIO_MAXIMO_CON_ARCHIVOS) return responder(origen, { error: "Los archivos pesan demasiado." }, 413);
  const texto = await request.text();
  if (texto.length > TAMANIO_MAXIMO_CON_ARCHIVOS) return responder(origen, { error: "Los archivos pesan demasiado." }, 413);
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    return responder(origen, { error: "No se pudo leer el pedido." }, 400);
  }
  const conArchivos = typeof crudo === "object" && crudo !== null && "archivos" in crudo && "contacto" in crudo;
  // Solo un pedido con contacto y archivos puede ser grande: una consulta de precio pesa unos pocos cientos de bytes.
  if (texto.length > TAMANIO_MAXIMO && !conArchivos) return responder(origen, { error: "Pedido demasiado grande." }, 413);

  // Trampa para bots: el sitio manda "sitio" vacio (campo oculto). Si viene lleno se
  // contesta como si se hubiera guardado, sin guardar nada.
  const trampa = typeof crudo === "object" && crudo !== null && "sitio" in crudo ? (crudo as { sitio: unknown }).sitio : "";
  const r = pedidoWebSchema.safeParse(crudo);
  if (!r.success) {
    const issue = r.error.issues[0];
    return responder(origen, { error: issue?.message ?? "Datos inválidos.", campo: issue?.path.join(".") }, 422);
  }
  const pedido = r.data;

  try {
    const ctx = await contextoCotizacion();
    const cot = cotizarPedido(pedido, ctx.tarifas);
    const cotizacion = {
      precio: cot.precio,
      unidadVenta: cot.unidadVenta,
      cantidad: cot.cantidad,
      subtotal: cot.subtotal,
      polimero: cot.polimero,
      cantidadTirada: cot.cantidadTirada,
      fecha: new Date().toISOString(),
    };

    if (!pedido.contacto) return responder(origen, { cotizacion });
    if (typeof trampa === "string" && trampa.trim() !== "") return responder(origen, { cotizacion, pedidoId: 0 });
    if (!limiteGuardar.permitir(ip)) {
      return responder(origen, { error: "Ya recibimos varios pedidos tuyos. Escribinos por WhatsApp." }, 429);
    }
    let archivos: ArchivoPedido[] = [];
    if (conArchivos) {
      const a = leerArchivosPedido((crudo as { archivos: unknown }).archivos);
      if (!a.ok) return responder(origen, { error: a.error, campo: "archivos" }, 422);
      archivos = a.archivos;
      const peso = archivos.reduce((t, x) => t + x.bytes.length, 0);
      // Tope diario entre todos: si alguien abusa, los pedidos siguen entrando, sin archivos.
      if (peso > 0 && (await bytesArchivosUltimoDia()) + peso > MAX_BYTES_ARCHIVOS_DIA) {
        console.warn("cotizador-web: tope diario de archivos alcanzado, el pedido entra sin archivos");
        archivos = [];
      }
    }
    const pedidoId = await guardarPedidoWeb({ ...pedido, contacto: pedido.contacto }, cot, ctx, undefined, archivos);
    return responder(origen, { cotizacion, pedidoId });
  } catch (e) {
    if (e instanceof PricingError) return responder(origen, { error: e.message }, 422);
    console.error("cotizador-web", e);
    return responder(origen, { error: "No pudimos calcular el precio ahora. Escribinos por WhatsApp." }, 500);
  }
}
