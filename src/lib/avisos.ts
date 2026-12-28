/**
 * Avisos en tiempo real de los pedidos que llegan del sitio (cotizador y Gepé).
 * Puro: lo usan la ruta `/api/avisos` y el componente `AvisosPedidos` del navegador.
 */

/** Cada cuanto pregunta el navegador si hay pedidos nuevos. En una pestaña de fondo el navegador lo espacia (hasta 1 por minuto). */
export const INTERVALO_AVISOS_MS = 15_000;

/** Como mucho, cuantos pedidos nuevos devuelve la ruta de una vez (el resto se ve en la bandeja). */
export const MAX_AVISOS = 5;

export type AvisoPedido = {
  id: number;
  origen: "cotizador" | "asistente";
  nombre: string;
  empresa: string | null;
  resumen: string;
  subtotal: number;
  /** Si ya es cliente, reconocido por el CUIT (`textoCoincidencia`); null si el pedido no trae CUIT. */
  cliente: string | null;
};

export type RespuestaAvisos = {
  /** Id del ultimo pedido web, atendido o no: desde ahi se pregunta la proxima vez. */
  ultimoId: number;
  /** Pedidos web sin atender (el numero de la campanita). */
  sinAtender: number;
  /** Pedidos sin atender posteriores al `desde` pedido, del mas viejo al mas nuevo. */
  pedidos: AvisoPedido[];
};

/** El `?desde=` de la ruta: un id entero no negativo, o null (la primera consulta, que no avisa nada). */
export function leerDesde(valor: string | null): number | null {
  if (valor === null || !/^\d{1,10}$/.test(valor)) return null;
  return Number(valor);
}

/** Los pedidos que todavia no se anunciaron (con sonido) en ninguna pestaña. */
export function porAnunciar(pedidos: AvisoPedido[], ultimoAnunciado: number): AvisoPedido[] {
  return pedidos.filter((p) => p.id > ultimoAnunciado);
}

const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

export function tituloAviso(p: AvisoPedido): string {
  return `Nuevo pedido web #${p.id}${p.origen === "asistente" ? " (Gepé)" : ""}`;
}

export function cuerpoAviso(p: AvisoPedido): string {
  const quien = p.empresa ? `${p.empresa} (${p.nombre})` : p.nombre;
  return `${quien}: ${p.resumen} · ${pesos.format(p.subtotal)}${p.cliente ? ` · ${p.cliente}` : ""}`;
}

/** Donde se ve el pedido en la bandeja. */
export function enlaceAviso(p: Pick<AvisoPedido, "id">): string {
  return `/presupuestos/web#pedido-${p.id}`;
}
