/**
 * Canal por el que llego un cliente. Modulo sin imports para que lo usen el schema,
 * los campos de cliente y las comisiones sin ciclos.
 */
export const CANALES_VENTA = ["propio", "gpbolsas", "instagram", "web"] as const;
export type Canal = (typeof CANALES_VENTA)[number];

export const ETIQUETA_CANAL: Record<Canal, string> = {
  propio: "Propio (lo trajo el vendedor)",
  gpbolsas: "GP Bolsas (vino por la empresa)",
  instagram: "Instagram",
  web: "Web",
};
