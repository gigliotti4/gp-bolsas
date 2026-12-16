import { z } from "zod";
import { redondear2 } from "./facturacion";
import { calcularItem, precioVenta } from "./pricing/engine";
import {
  CONDICIONES,
  PEGAS_ITEM,
  PERFORACIONES_ITEM,
  PricingError,
  TIPOS,
  type Condicion,
  type ItemEntrada,
  type ResultadoItem,
  type Tarifas,
} from "./pricing/types";

/**
 * Validacion y calculo de un presupuesto completo. Lo usa el servidor al
 * guardar (siempre recalcula) y el editor en el navegador para el precio en vivo.
 */

const entradaSchema = z
  .object({
    categoria: z.enum(["bolsa", "bobina"]).default("bolsa"),
    tipo: z.enum(TIPOS).optional(),
    unidadVenta: z.enum(["Unid", "Kg"]),
    ancho: z.number({ error: "Ingresá el ancho." }).positive("El ancho debe ser mayor a 0.").max(300, "El ancho máximo es 300 cm."),
    // 0 = sin largo, solo en bobina (ver el refine).
    largo: z.number({ error: "Ingresá el largo." }).min(0, "El largo no puede ser negativo.").max(1000, "El largo máximo es 1000 cm."),
    metrosBobina: z.number().positive("Los metros por bobina deben ser mayores a 0.").max(100000).optional(),
    fuelle: z.number().min(0).max(100).optional(),
    micrones: z.number({ error: "Ingresá los micrones." }).positive("Los micrones deben ser mayores a 0.").max(500, "Los micrones máximos son 500."),
    material: z.string().min(1, "Elegí el material."),
    masterPct: z.number().min(0).max(0.5),
    colorMaster: z.string(),
    colores: z.number().int().min(0).max(6),
    caras: z.number().int().min(1).max(2),
    confeccion: z.string(),
    adicional: z.string(),
    extra: z.number().min(0),
    margen: z.number().min(0).max(5),
    rinon: z.boolean().optional(),
    perforacion: z.enum(PERFORACIONES_ITEM).optional(),
    pega: z.enum(PEGAS_ITEM).optional(),
    solapa: z.boolean().optional(),
    ultrasonido: z.boolean().optional(),
    refilado: z.boolean().optional(),
    abiertoMedio: z.boolean().optional(),
    aclaracion: z.string().trim().max(120, "La aclaración admite hasta 120 caracteres.").optional(),
    metros: z.number().positive("Los metros a producir deben ser mayores a 0.").max(1_000_000, "Como máximo 1.000.000 de metros.").optional(),
    polimero: z
      .object({
        ancho: z.number().positive("El ancho del diseño debe ser mayor a 0.").max(300, "El ancho del diseño es como máximo 300 cm."),
        largo: z.number().positive("El largo del diseño debe ser mayor a 0.").max(1000, "El largo del diseño es como máximo 1000 cm."),
      })
      .optional(),
  })
  .superRefine((e, ctx) => {
    if (e.categoria === "bolsa" && e.largo === 0) {
      ctx.addIssue({ code: "custom", path: ["largo"], message: "Ingresá el largo." });
    }
    if (e.categoria === "bobina" && e.unidadVenta === "Unid" && !e.metrosBobina && e.largo === 0) {
      ctx.addIssue({ code: "custom", path: ["metrosBobina"], message: "Para vender la bobina por unidad cargá los metros por bobina." });
    }
  });

export const itemSchema = z
  .object({
    descripcion: z.string().trim().max(200),
    codigoInterno: z.string().trim().max(50),
    /** Unidades o kg pedidos. Opcional: sin cantidad solo se informa el precio. */
    cantidad: z.number().positive("La cantidad debe ser mayor a 0.").max(100_000_000, "La cantidad es como máximo 100.000.000.").nullable(),
    entrada: entradaSchema,
  })
  .superRefine((it, ctx) => {
    if (it.cantidad !== null && it.entrada.unidadVenta === "Unid" && !Number.isInteger(it.cantidad)) {
      ctx.addIssue({ code: "custom", path: ["cantidad"], message: "Por unidad la cantidad va sin decimales." });
    }
  });

export const presupuestoSchema = z.object({
  clienteId: z.number().int().positive("Elegí el cliente."),
  condicion: z.enum(CONDICIONES),
  conFactura: z.boolean(),
  validezDias: z.number().int().min(1).max(90),
  notas: z.string().trim().max(2000),
  /** Version de parametros y dolar con los que el usuario vio los precios. */
  parametrosId: z.number().int(),
  dolar: z.number().positive(),
  /** Cobrar el polimero de impresion (por unica vez; se precarga en la primera compra del cliente). */
  cobraPolimero: z.boolean().default(false),
  items: z.array(itemSchema).min(1, "Agregá al menos un ítem.").max(100),
});

export type ItemPayload = z.infer<typeof itemSchema>;
export type PresupuestoPayload = z.infer<typeof presupuestoSchema>;

export type ItemCalculado = {
  descripcion: string;
  codigoInterno: string;
  cantidad: number | null;
  entrada: ItemEntrada;
  resultado: ResultadoItem;
  /** Precio por unidad o por kg segun la condicion elegida. */
  precio: number;
};

export type CalculoPresupuesto =
  | {
      ok: true;
      items: ItemCalculado[];
      /** Suma de cantidad x precio de los items. */
      total: number;
      /** Polimero a cobrar (0 si no se cobra). */
      polimero: number;
      /** Total + polimero ("Total Completo" del Excel). */
      totalCompleto: number;
    }
  | { ok: false; errores: { item: number; mensaje: string }[] };

/** Calcula todos los items. Si alguno falla, informa cual y por que. */
export function calcularPresupuesto(
  p: Pick<PresupuestoPayload, "items" | "condicion" | "conFactura"> & { cobraPolimero?: boolean },
  tarifas: Tarifas,
): CalculoPresupuesto {
  const items: ItemCalculado[] = [];
  const errores: { item: number; mensaje: string }[] = [];

  p.items.forEach((it, i) => {
    try {
      const resultado = calcularItem(it.entrada as ItemEntrada, tarifas, {
        conFactura: p.conFactura,
      });
      items.push({
        descripcion: it.descripcion,
        codigoInterno: it.codigoInterno,
        cantidad: it.cantidad,
        entrada: it.entrada as ItemEntrada,
        resultado,
        precio: precioCobrado(resultado, it.entrada.unidadVenta, p.condicion as Condicion),
      });
    } catch (e) {
      if (e instanceof PricingError) errores.push({ item: i, mensaje: e.message });
      else throw e;
    }
  });

  if (errores.length > 0) return { ok: false, errores };
  const total = totalItems(items);
  const polimero = polimeroAPagar(items, p.cobraPolimero ?? false);
  if (!Number.isFinite(total) || !Number.isFinite(polimero)) {
    return { ok: false, errores: [{ item: 0, mensaje: "El precio no se pudo calcular: revisá las medidas y los parámetros." }] };
  }
  return { ok: true, items, total, polimero, totalCompleto: redondear2(total + polimero) };
}

/**
 * Precio que se cobra: el del motor redondeado a centavos. Es el que se guarda
 * en el item y pasa a la nota de venta y a la factura, asi el total del
 * presupuesto coincide con el de esos comprobantes.
 */
export function precioCobrado(r: ResultadoItem, unidadVenta: "Unid" | "Kg", condicion: Condicion): number {
  return redondear2(precioVenta(r, unidadVenta, condicion));
}

/** Suma de cantidad x precio, cada renglon redondeado a centavos como en la nota de venta. */
export function totalItems(items: readonly { cantidad: number | null; precio: number }[]): number {
  return redondear2(items.reduce((acc, it) => acc + redondear2((it.cantidad ?? 0) * it.precio), 0));
}

/** Polimero del presupuesto: la suma del de cada item impreso, si se cobra. Sirve para items guardados (sin el campo = 0). */
export function polimeroAPagar(items: readonly { resultado: Pick<ResultadoItem, "polimero"> }[], cobra: boolean): number {
  return cobra ? redondear2(items.reduce((acc, it) => acc + (it.resultado.polimero ?? 0), 0)) : 0;
}
