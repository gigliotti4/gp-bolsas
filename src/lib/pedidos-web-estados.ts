/** Estados de un pedido del cotizador web. Modulo aparte para que schema.ts no importe el motor. */
export const ESTADOS_PEDIDO_WEB = ["nuevo", "convertido", "descartado"] as const;
export type EstadoPedidoWeb = (typeof ESTADOS_PEDIDO_WEB)[number];

export const ETIQUETA_ESTADO_PEDIDO_WEB: Record<EstadoPedidoWeb, string> = {
  nuevo: "Nuevo",
  convertido: "Presupuestado",
  descartado: "Descartado",
};

/** De donde vino el pedido: el formulario del cotizador o el asistente virtual (chat). */
export const ORIGENES_PEDIDO_WEB = ["cotizador", "asistente"] as const;
export type OrigenPedidoWeb = (typeof ORIGENES_PEDIDO_WEB)[number];

/** Quien escribio cada renglon de una charla del asistente ("sistema": lo que hizo el servidor). */
export const ROLES_MENSAJE_ASISTENTE = ["visitante", "asistente", "sistema"] as const;
export type RolMensajeAsistente = (typeof ROLES_MENSAJE_ASISTENTE)[number];
