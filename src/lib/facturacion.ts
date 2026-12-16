import { z } from "zod";

/**
 * Facturacion: mientras la factura la emite iPN (o el portal de ARCA), aca solo
 * se registra lo emitido contra el presupuesto aceptado y se calcula cuanto
 * falta facturar. Modulo puro (sin base ni Next): lo comparten el servidor,
 * el navegador y los tests. Las tablas quedan preparadas para la etapa 2
 * (emision directa por WSFEv1): `origen = "arca"`, `cae`, `caeVence`.
 */

/** Condicion frente al IVA del cliente (necesaria para facturar en ARCA). */
export const CONDICIONES_IVA = [
  "Responsable Inscripto",
  "Monotributo",
  "Exento",
  "Consumidor Final",
] as const;
export type CondicionIva = (typeof CONDICIONES_IVA)[number];

/** Factura A/B y nota de credito A/B. Las notas de credito restan del facturado. */
export const TIPOS_COMPROBANTE = ["FA", "FB", "NCA", "NCB"] as const;
export type TipoComprobante = (typeof TIPOS_COMPROBANTE)[number];
export const ETIQUETA_TIPO_COMPROBANTE: Record<TipoComprobante, string> = {
  FA: "Factura A",
  FB: "Factura B",
  NCA: "Nota de crédito A",
  NCB: "Nota de crédito B",
};
export function esNotaCredito(tipo: TipoComprobante): boolean {
  return tipo === "NCA" || tipo === "NCB";
}

/** De donde salio el numero: iPN (hoy), ARCA por web service (etapa 2) o cargado a mano. */
export const ORIGENES_COMPROBANTE = ["ipn", "arca", "manual"] as const;
export type OrigenComprobante = (typeof ORIGENES_COMPROBANTE)[number];

export const ALICUOTAS_IVA = [0.21, 0.105, 0] as const;
export type AlicuotaIva = (typeof ALICUOTAS_IVA)[number];
export const ETIQUETA_ALICUOTA: Record<string, string> = {
  "0.21": "21 %",
  "0.105": "10,5 %",
  "0": "0 % (exento / no gravado)",
};

/** Responsable Inscripto recibe A; el resto, B. Sin condicion no se puede saber. */
export function tipoFacturaPara(condicionIva: CondicionIva | null | undefined): "FA" | "FB" | null {
  if (!condicionIva) return null;
  return condicionIva === "Responsable Inscripto" ? "FA" : "FB";
}

/** A centavos. EPSILON: 1,005 x 100 da 100,49999… en coma flotante; sin el ajuste redondea a 1,00. */
export function redondear2(x: number): number {
  return Math.round((x + Math.sign(x) * Number.EPSILON) * 100) / 100;
}

/** Fecha de hoy en la fabrica como "aaaa-mm-dd" (para precargar los <input type="date">). */
export function hoyIso(ahora = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);
}

export type Importes = { neto: number; iva: number; total: number };

/** Neto, IVA y total redondeados a centavos, como los muestra la factura. */
export function calcularImportes(neto: number, alicuota: number): Importes {
  const n = redondear2(neto);
  const iva = redondear2(n * alicuota);
  return { neto: n, iva, total: redondear2(n + iva) };
}

/** 3, 1234 -> "0003-00001234". */
export function formatearNumeroComprobante(puntoVenta: number, numero: number): string {
  return `${String(puntoVenta).padStart(4, "0")}-${String(numero).padStart(8, "0")}`;
}

/** "0003-00001234", "3-1234" o "00003 00001234" -> { puntoVenta: 3, numero: 1234 }. */
export function parsearNumeroComprobante(texto: string): { puntoVenta: number; numero: number } | null {
  const m = /^\s*(\d{1,5})\s*[-\s]\s*(\d{1,8})\s*$/.exec(texto);
  if (!m) return null;
  const puntoVenta = Number(m[1]);
  const numero = Number(m[2]);
  if (puntoVenta < 1 || numero < 1) return null;
  return { puntoVenta, numero };
}

export type ComprobanteMinimo = { tipo: TipoComprobante; neto: number };

/** Neto facturado con signo: facturas suman, notas de credito restan. */
export function facturadoNeto(comprobantes: ComprobanteMinimo[]): number {
  return redondear2(comprobantes.reduce((acc, c) => acc + (esNotaCredito(c.tipo) ? -c.neto : c.neto), 0));
}

/**
 * Produccion terminada: el presupuesto tiene al menos una OT (sin contar las
 * canceladas) y todas estan terminadas. Es cuando se factura.
 */
export function produccionTerminada(estadosOt: readonly string[]): boolean {
  const vigentes = estadosOt.filter((e) => e !== "cancelada");
  return vigentes.length > 0 && vigentes.every((e) => e === "terminada");
}

/** Lo que falta facturar del presupuesto (nunca negativo). */
export function saldoAFacturar(totalPresupuesto: number, comprobantes: ComprobanteMinimo[]): number {
  return Math.max(redondear2(totalPresupuesto - facturadoNeto(comprobantes)), 0);
}

export type EstadoFacturacion = "no_aplica" | "sin_facturar" | "parcial" | "facturado";

const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

/**
 * Resumen para listados y avisos. `no_aplica` cuando el presupuesto no tiene
 * total (items sin cantidad). Se considera facturado con una tolerancia de
 * $1 por redondeos entre sistemas.
 */
export function resumenFacturacion(
  totalPresupuesto: number,
  comprobantes: ComprobanteMinimo[],
): ResumenFacturacion {
  return resumenDesdeFacturado(totalPresupuesto, facturadoNeto(comprobantes));
}

export type ResumenFacturacion = { estado: EstadoFacturacion; texto: string; facturado: number; saldo: number };

/** Igual que `resumenFacturacion` pero con el neto facturado ya sumado (listados). */
export function resumenDesdeFacturado(totalPresupuesto: number, facturado: number): ResumenFacturacion {
  const saldo = Math.max(redondear2(totalPresupuesto - facturado), 0);
  if (totalPresupuesto <= 0) return { estado: "no_aplica", texto: "Sin total", facturado, saldo: 0 };
  if (facturado <= 0) return { estado: "sin_facturar", texto: "Sin facturar", facturado, saldo };
  if (saldo < 1) return { estado: "facturado", texto: "Facturado", facturado, saldo: 0 };
  return {
    estado: "parcial",
    texto: `Facturado ${pesos.format(facturado)} de ${pesos.format(totalPresupuesto)}`,
    facturado,
    saldo,
  };
}

export type BorradorFactura = {
  /** null si no se sabe la condicion de IVA del cliente. */
  tipo: "FA" | "FB" | null;
  neto: number;
  iva: number;
  total: number;
  alicuota: AlicuotaIva;
  /** Cosas a revisar antes de facturar; no impiden registrar. */
  avisos: string[];
};

/**
 * Lo que el admin tiene que cargar en iPN/ARCA: tipo segun el cliente y el
 * saldo pendiente con IVA al 21 %. Se muestra precargado en el formulario.
 */
export function borradorFactura(p: {
  condicionIva: CondicionIva | null;
  cuit: string | null;
  conFactura: boolean;
  total: number;
  comprobantes: ComprobanteMinimo[];
}): BorradorFactura {
  const tipo = tipoFacturaPara(p.condicionIva);
  const saldo = saldoAFacturar(p.total, p.comprobantes);
  const alicuota: AlicuotaIva = 0.21;
  const { neto, iva, total } = calcularImportes(saldo, alicuota);
  const avisos: string[] = [];
  if (!p.condicionIva) avisos.push("El cliente no tiene cargada la condición frente al IVA: no se sabe si va factura A o B.");
  if (!p.cuit) {
    avisos.push(
      tipo === "FA"
        ? "El cliente no tiene CUIT cargado: la factura A lo necesita."
        : "El cliente no tiene CUIT/DNI cargado: ARCA lo pide en la factura B a partir de cierto monto.",
    );
  }
  if (!p.conFactura) avisos.push("El presupuesto se cotizó «sin factura». Revisá la condición antes de facturar.");
  if (p.total <= 0) avisos.push("El presupuesto no tiene total: los ítems no tienen cantidad.");
  else if (saldo === 0) avisos.push("El presupuesto ya está facturado completo.");
  return { tipo, neto, iva, total, alicuota, avisos };
}

// --- Formularios ----------------------------------------------------------------

const FECHA_ISO = /^\d{4}-\d{2}-\d{2}$/;

export const comprobanteSchema = z.object({
  tipo: z.enum(TIPOS_COMPROBANTE, { error: "Elegí el tipo de comprobante." }),
  puntoVenta: z
    .number({ error: "Ingresá el punto de venta." })
    .int("El punto de venta es un número entero.")
    .min(1, "El punto de venta va de 1 a 99999.")
    .max(99999, "El punto de venta va de 1 a 99999."),
  numero: z
    .number({ error: "Ingresá el número del comprobante." })
    .int("El número es entero.")
    .min(1, "El número va de 1 a 99999999.")
    .max(99_999_999, "El número va de 1 a 99999999."),
  fecha: z.string().regex(FECHA_ISO, "Ingresá la fecha del comprobante."),
  neto: z.number({ error: "Ingresá el neto (sin IVA)." }).positive("El neto debe ser mayor a 0."),
  alicuota: z.number({ error: "Elegí la alícuota." }).refine((v) => (ALICUOTAS_IVA as readonly number[]).includes(v), "Alícuota inválida."),
  cae: z.string().trim().regex(/^\d{14}$/, "El CAE tiene 14 dígitos.").or(z.literal("")),
  caeVence: z.string().regex(FECHA_ISO, "Fecha de vencimiento del CAE inválida.").or(z.literal("")),
  detalle: z.string().trim().max(200, "El detalle admite hasta 200 caracteres."),
});
export type ComprobanteDatos = z.infer<typeof comprobanteSchema>;

export const remitoSchema = z
  .object({
    numero: z.string().trim().min(1, "Ingresá el número del remito.").max(30, "El número admite hasta 30 caracteres."),
    fecha: z.string().regex(FECHA_ISO, "Ingresá la fecha del remito."),
    cantidad: z.number().min(0, "La cantidad no puede ser negativa.").nullable(),
    kg: z.number().min(0, "Los kg no pueden ser negativos.").nullable(),
    bultos: z.number().int("Los bultos son un número entero.").min(0, "Los bultos no pueden ser negativos.").nullable(),
    transporte: z.string().trim().max(100, "El transporte admite hasta 100 caracteres."),
    observaciones: z.string().trim().max(500, "Las observaciones admiten hasta 500 caracteres."),
  })
  .refine((r) => r.cantidad !== null || r.kg !== null || r.bultos !== null, {
    message: "Cargá al menos la cantidad, los kg o los bultos entregados.",
    path: ["cantidad"],
  });
export type RemitoDatos = z.infer<typeof remitoSchema>;

/** "1.234,56" -> 1234.56; "" -> null; "abc" -> NaN (asi el schema lo rechaza con su mensaje). */
export function numeroDeTexto(texto: string | undefined): number | null {
  let s = (texto ?? "").trim().replace(/\s|\$/g, "");
  if (s === "") return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

type Crudo = Record<string, string | undefined>;
export type Parseo<T> = { ok: true; datos: T } | { ok: false; error: string };

function primerError(issues: { message: string }[]): string {
  return issues[0]?.message ?? "Datos inválidos.";
}

/**
 * Convierte los textos del formulario en `ComprobanteDatos`. Si en "número"
 * pegaron el completo ("0003-00001234"), se separa solo.
 */
export function parsearComprobante(crudo: Crudo): Parseo<ComprobanteDatos> {
  let puntoVenta = numeroDeTexto(crudo.puntoVenta);
  let numero = numeroDeTexto(crudo.numero);
  const completo = parsearNumeroComprobante(crudo.numero ?? "");
  if (completo && Number.isNaN(numero)) {
    puntoVenta = completo.puntoVenta;
    numero = completo.numero;
  }
  const r = comprobanteSchema.safeParse({
    tipo: crudo.tipo,
    puntoVenta: puntoVenta ?? undefined,
    numero: numero ?? undefined,
    fecha: (crudo.fecha ?? "").trim(),
    neto: numeroDeTexto(crudo.neto) ?? undefined,
    alicuota: numeroDeTexto(crudo.alicuota) ?? undefined,
    cae: crudo.cae ?? "",
    caeVence: (crudo.caeVence ?? "").trim(),
    detalle: crudo.detalle ?? "",
  });
  return r.success ? { ok: true, datos: r.data } : { ok: false, error: primerError(r.error.issues) };
}

export function parsearRemito(crudo: Crudo): Parseo<RemitoDatos> {
  const r = remitoSchema.safeParse({
    numero: crudo.numero ?? "",
    fecha: (crudo.fecha ?? "").trim(),
    cantidad: numeroDeTexto(crudo.cantidad),
    kg: numeroDeTexto(crudo.kg),
    bultos: numeroDeTexto(crudo.bultos),
    transporte: crudo.transporte ?? "",
    observaciones: crudo.observaciones ?? "",
  });
  return r.success ? { ok: true, datos: r.data } : { ok: false, error: primerError(r.error.issues) };
}

/** "2 remitos · 9.800 u · 86,5 kg · 12 bultos" para listados; "—" sin remitos. */
export function resumenRemitos(remitos: { cantidad: number | null; kg: number | null; bultos: number | null }[]): string {
  if (remitos.length === 0) return "—";
  const suma = (k: "cantidad" | "kg" | "bultos") => remitos.reduce((acc, r) => acc + (r[k] ?? 0), 0);
  const n = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
  const partes = [`${remitos.length} ${remitos.length === 1 ? "remito" : "remitos"}`];
  const cantidad = suma("cantidad");
  const kg = suma("kg");
  const bultos = suma("bultos");
  if (cantidad > 0) partes.push(`${n.format(cantidad)} u`);
  if (kg > 0) partes.push(`${n.format(kg)} kg`);
  if (bultos > 0) partes.push(`${n.format(bultos)} bultos`);
  return partes.join(" · ");
}
