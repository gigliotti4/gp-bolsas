/** Estados de un pedido del cotizador web. Modulo aparte para que schema.ts no importe el motor. */
export const ESTADOS_PEDIDO_WEB = ["nuevo", "convertido", "descartado"] as const;
export type EstadoPedidoWeb = (typeof ESTADOS_PEDIDO_WEB)[number];

export const ETIQUETA_ESTADO_PEDIDO_WEB: Record<EstadoPedidoWeb, string> = {
  nuevo: "Nuevo",
  convertido: "Presupuestado",
  descartado: "Descartado",
};
