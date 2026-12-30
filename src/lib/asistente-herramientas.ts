import "server-only";
import type { Herramientas } from "./asistente-sesion";
import type { Llamada } from "./asistente-turno";
import {
  CONTACTO_GP,
  HERRAMIENTA_COTIZAR,
  HERRAMIENTA_MINIMO,
  HERRAMIENTA_PEDIDO,
  MAX_PEDIDOS_CONVERSACION,
  leerEntradaHerramienta,
  leerEntradaMinimo,
  resultadoCotizacion,
  resultadoMinimo,
  resumenConfirmacion,
} from "./asistente-web";
import { agregarMensajes, pedidosDeConversacion } from "./asistente-web-datos";
import { cotizarPedido, type CotizacionWeb, type PedidoWeb } from "./cotizador-web";
import { contextoCotizacion, type ContextoCotizacion } from "./parametros";
import { guardarPedidoWeb } from "./pedidos-web";
import { PricingError } from "./pricing/types";

/**
 * Las herramientas del asistente, contestadas por este servidor con la misma logica
 * que POST /api/cotizador-web: el agente nunca ve tarifas ni el desglose, solo el
 * precio final ya formateado. `permitirGuardar` es el limite de pedidos por IP.
 */
export function herramientasAsistente(opts: { conversacionId: number; permitirGuardar: () => boolean }): Herramientas {
  type Cotizado = { error: string } | { pedido: PedidoWeb; cot: CotizacionWeb; ctx: ContextoCotizacion };
  const cotizar = async (entrada: unknown, conContacto: boolean): Promise<Cotizado> => {
    const r = leerEntradaHerramienta(entrada, conContacto);
    if (!r.ok) return { error: `Datos inválidos: ${r.error}. Preguntale al visitante lo que falte.` };
    try {
      const ctx = await contextoCotizacion();
      return { pedido: r.pedido, cot: cotizarPedido(r.pedido, ctx.tarifas), ctx };
    } catch (e) {
      if (e instanceof PricingError) return { error: `No se pudo cotizar esa bolsa: ${e.message}` };
      throw e;
    }
  };

  return {
    async ejecutar(ll: Llamada) {
      if (ll.nombre === HERRAMIENTA_MINIMO) {
        const r = leerEntradaMinimo(ll.entrada);
        if (!r.ok) return { texto: `Datos inválidos: ${r.error}. Preguntale al visitante lo que falte.`, error: true };
        try {
          const ctx = await contextoCotizacion();
          return { texto: resultadoMinimo(r.pedido, cotizarPedido(r.pedido, ctx.tarifas).cantidadTirada) };
        } catch (e) {
          if (e instanceof PricingError) return { texto: `No se pudo calcular el mínimo: ${e.message}`, error: true };
          throw e;
        }
      }
      if (ll.nombre === HERRAMIENTA_COTIZAR) {
        const c = await cotizar(ll.entrada, false);
        if ("error" in c) return { texto: c.error, error: true };
        return { texto: resultadoCotizacion(c.pedido, c.cot) };
      }
      if (ll.nombre === HERRAMIENTA_PEDIDO) {
        const c = await cotizar(ll.entrada, true);
        if ("error" in c) return { texto: c.error, error: true };
        if ((await pedidosDeConversacion(opts.conversacionId)) >= MAX_PEDIDOS_CONVERSACION || !opts.permitirGuardar()) {
          return {
            texto: `No se pueden dejar más pedidos desde esta charla. Pedile al visitante que escriba por WhatsApp al ${CONTACTO_GP.whatsapp}.`,
            error: true,
          };
        }
        const pedido = c.pedido as PedidoWeb & { contacto: NonNullable<PedidoWeb["contacto"]> };
        const numero = await guardarPedidoWeb(pedido, c.cot, c.ctx, { conversacionId: opts.conversacionId, evento: ll.evento });
        await agregarMensajes(opts.conversacionId, [{ rol: "sistema", texto: `Pedido web #${numero} enviado a Ventas.` }]);
        return {
          texto: `Pedido registrado con el número ${numero}. Ventas lo va a contactar al ${pedido.contacto.telefono} para confirmar precio, plazo de entrega y diseño.`,
          salida: { t: "pedido", numero },
        };
      }
      return { texto: `Herramienta desconocida: ${ll.nombre}.`, error: true };
    },

    async preparar(ll: Llamada) {
      if (ll.nombre !== HERRAMIENTA_PEDIDO) return { rechazo: "Esta herramienta no necesita confirmación." };
      const c = await cotizar(ll.entrada, true);
      if ("error" in c) return { rechazo: c.error };
      return { resumen: resumenConfirmacion(c.pedido, c.cot) };
    },
  };
}
