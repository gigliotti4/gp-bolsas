import { z } from "zod";
import { armarDescripcion } from "./descripcion-item";
import { normalizarCuit, TIPOS_DOCUMENTO, validarCuit } from "./cuit";
import { CONDICIONES_IVA } from "./facturacion";
import type { ItemEntrada } from "./pricing/types";
import type { CambioHistorial } from "./historial";

/**
 * Nota de venta: el pedido confirmado que hasta ahora se hacia en iPN
 * ("NOTA DE VENTA N° 0001-00000533"). Sale de un presupuesto, con codigo,
 * descripcion, cantidad y precio sin IVA por renglon. No es un comprobante
 * fiscal: la factura la sigue emitiendo iPN. Sin dependencias de Next ni de la
 * base: se comparte con el navegador y tiene tests.
 */

export const ESTADOS_NOTA_VENTA = ["emitida", "anulada"] as const;
export type EstadoNotaVenta = (typeof ESTADOS_NOTA_VENTA)[number];

export const UNIDADES_NOTA_VENTA = ["Unid", "Kg"] as const;

/** Punto de venta de las notas de venta (el mismo que usaba iPN). */
export const PUNTO_VENTA_NOTA_VENTA = 1;

/**
 * Primer numero que da la app: sigue la numeracion de iPN, donde la ultima
 * nota de venta fue la 0001-00000533 (09/12/2026).
 */
export const PRIMER_NUMERO_NOTA_VENTA = 534;

export const CONDICIONES_VENTA_NV = ["Cuenta corriente", "Contado"] as const;
export const CONDICIONES_ENTREGA_NV = ["Retira el cliente", "Envío a domicilio", "Por transporte"] as const;

/** Estados del presupuesto desde los que se puede emitir (si no esta aceptado, pasa a aceptado). */
export const ESTADOS_PRESUPUESTO_CON_NV = ["borrador", "enviado", "aceptado"] as const;

/** "0001-00000534". */
export function formatearNumeroNotaVenta(puntoVenta: number, numero: number): string {
  return `${String(puntoVenta).padStart(4, "0")}-${String(numero).padStart(8, "0")}`;
}

/** Siguiente numero: el ultimo + 1, nunca por debajo del primero de la app. */
export function siguienteNumeroNotaVenta(ultimo: number | null): number {
  return Math.max((ultimo ?? 0) + 1, PRIMER_NUMERO_NOTA_VENTA);
}

/** Condicion de venta a precargar: la del cliente (viene de iPN) o, si no, segun la del presupuesto. */
export function condicionVentaSugerida(condicionPresupuesto: string, condicionCliente: string | null = null): string {
  if (condicionCliente?.trim()) return condicionCliente.trim();
  return condicionPresupuesto === "Contado" ? "Contado" : "Cuenta corriente";
}

type DatosDomicilio = {
  direccion: string | null;
  localidad: string | null;
  codigoPostal: string | null;
  provincia: string | null;
  direccionFiscal?: string | null;
  localidadFiscal?: string | null;
  cpFiscal?: string | null;
  provinciaFiscal?: string | null;
};

/** "Lavalle 550, Bernal, Quilmes (1876), Buenos Aires"; si no hay comercial, el fiscal. */
export function domicilioCliente(c: DatosDomicilio): string | null {
  const armar = (dir?: string | null, loc?: string | null, cp?: string | null, prov?: string | null) => {
    const localidad = [loc?.trim(), cp?.trim() ? `(${cp.trim()})` : null].filter(Boolean).join(" ");
    const partes = [dir?.trim(), localidad, prov?.trim()].filter(Boolean);
    return partes.length ? partes.join(", ") : null;
  };
  return armar(c.direccion, c.localidad, c.codigoPostal, c.provincia) ?? armar(c.direccionFiscal, c.localidadFiscal, c.cpFiscal, c.provinciaFiscal);
}

// EPSILON: 1,005 x 100 da 100,49999… en coma flotante; sin el ajuste redondea a 1,00.
const redondear2 = (n: number) => Math.round((n + Math.sign(n) * Number.EPSILON) * 100) / 100;

/**
 * Descripcion del renglon. Un item con categoria (desde 2026-12) ya trae la
 * descripcion armada con sus datos ("Bs Tubo Cristal B/D de 25x50/60mic - ..."):
 * va tal cual. Los items anteriores la arman al estilo de iPN:
 * "Bs:P/separadores - A/D Natural de 24x15/20 mic - SIN IMPRESIÓN - Bs Tubo / Lateral".
 */
export function descripcionSugerida(entrada: ItemEntrada, descripcion: string | null): string {
  const e = entrada;
  if (e.categoria !== undefined) return descripcion?.trim() || armarDescripcion(e);
  const medida = `${e.largo > 0 ? `${e.ancho}x${e.largo}` : e.ancho}${e.fuelle ? `+${e.fuelle}` : ""}/${e.micrones} mic`;
  const material = [e.material, e.colorMaster].filter(Boolean).join(" ");
  const impresion =
    e.colores === 0 ? "SIN IMPRESIÓN" : `${e.colores} color${e.colores === 1 ? "" : "es"} ${e.caras} cara${e.caras === 1 ? "" : "s"}`;
  const confeccion = [e.confeccion, e.adicional].filter(Boolean).join(" / ");
  const partes = [descripcion?.trim() || null, `${material} de ${medida}`, impresion, confeccion || null];
  return partes.filter(Boolean).join(" - ");
}

/** Renglon precargado desde un item del presupuesto. */
export type RenglonBorrador = {
  /** null en renglones que no salen de un item (el polimero). */
  presupuestoItemId: number | null;
  codigo: string;
  descripcion: string;
  cantidad: number | null;
  unidad: (typeof UNIDADES_NOTA_VENTA)[number];
  precio: number;
  /** El codigo todavia no esta en el catalogo: el articulo se crea al emitir. */
  articuloNuevo?: boolean;
  /** Precio del item en el presupuesto: si el renglon lo cambia, se avisa. */
  precioPresupuesto?: number | null;
  /** Arranca destildado (al modificar, los items que no estan en la nota). */
  incluir?: boolean;
};

export function renglonDesdeItem(it: {
  id: number;
  codigoInterno: string | null;
  descripcion: string | null;
  cantidad: number | null;
  precio: number;
  entrada: ItemEntrada;
}): RenglonBorrador {
  return {
    presupuestoItemId: it.id,
    codigo: it.codigoInterno ?? "",
    descripcion: descripcionSugerida(it.entrada, it.descripcion),
    cantidad: it.cantidad,
    unidad: it.entrada.unidadVenta,
    precio: redondear2(it.precio),
    precioPresupuesto: redondear2(it.precio),
  };
}

/** Renglon del polimero del diseño, que el cliente paga una sola vez (primera compra). */
export function renglonPolimero(monto: number): RenglonBorrador {
  return { presupuestoItemId: null, codigo: "", descripcion: "Polímero", cantidad: 1, unidad: "Unid", precio: redondear2(monto) };
}

/** Subtotal del renglon redondeado a centavos, como lo imprime iPN (18.333 x 10 = 183.330,00). */
export function subtotalRenglon(cantidad: number, precio: number): number {
  return redondear2(cantidad * precio);
}

export function totalNotaVenta(renglones: { cantidad: number; precio: number }[]): number {
  return redondear2(renglones.reduce((acc, r) => acc + subtotalRenglon(r.cantidad, r.precio), 0));
}

/**
 * Numero escrito a la argentina: "18.333" = 18333, "15,05", "1.234,5". Sin coma,
 * el punto es de miles si separa grupos de 3 ("20.000") y si no es decimal ("15.05").
 */
export function numeroDeTextoNv(v: unknown): number {
  if (typeof v === "number") return v;
  const t = String(v ?? "").trim();
  if (t === "") return Number.NaN;
  if (t.includes(",")) return Number(t.replace(/\./g, "").replace(",", "."));
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return Number(t.replace(/\./g, ""));
  return Number(t);
}

const numero = (regla: z.ZodNumber) => z.preprocess(numeroDeTextoNv, regla);

const renglonSchema = z.object({
  presupuestoItemId: z.number().int().positive().nullable(),
  codigo: z.string().trim().max(60, "El código puede tener hasta 60 caracteres."),
  descripcion: z.string().trim().min(1, "Falta la descripción.").max(300, "La descripción puede tener hasta 300 caracteres."),
  cantidad: numero(z.number({ error: "Cantidad inválida." }).positive("La cantidad tiene que ser mayor a 0.")),
  unidad: z.enum(UNIDADES_NOTA_VENTA),
  precio: numero(
    z
      .number({ error: "Precio inválido." })
      .min(0, "El precio no puede ser negativo.")
      .refine((x) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-6, "El precio admite hasta 2 decimales."),
  ),
});

/** El mismo item del presupuesto no puede ir en dos renglones (el historial y la OT los emparejan por item). */
const renglonesSchema = z
  .array(renglonSchema)
  .min(1, "Incluí al menos un renglón.")
  .max(50)
  .refine(
    (rs) => {
      const ids = rs.flatMap((r) => (r.presupuestoItemId === null ? [] : [r.presupuestoItemId]));
      return new Set(ids).size === ids.length;
    },
    { message: "Un ítem del presupuesto aparece en dos renglones." },
  );

// --- Datos del cliente que pide la nota de venta ---------------------------

const requerido = (falta: string, max: number) => z.string().trim().min(1, falta).max(max, `Máximo ${max} caracteres.`);

/**
 * Datos del cliente obligatorios para emitir la nota de venta (se guardan en
 * la ficha). Con factura hacen falta CUIT valido y condicion frente al IVA (de
 * eso sale FA o FB); sin factura, tipo y numero de documento.
 */
export function datosClienteNvSchema(conFactura: boolean) {
  const base = {
    direccion: requerido("Falta la dirección del cliente.", 200),
    localidad: requerido("Falta la localidad del cliente.", 100),
    codigoPostal: requerido("Falta el código postal del cliente.", 10),
    provincia: z.string().trim().max(60, "Máximo 60 caracteres."),
    telefono: requerido("Falta el teléfono del cliente.", 40),
  };
  if (conFactura) {
    return z.object({
      ...base,
      cuit: z
        .string()
        .trim()
        .refine(validarCuit, "El CUIT del cliente no es válido: revisá los 11 números.")
        .transform(normalizarCuit),
      condicionIva: z.enum(CONDICIONES_IVA, { error: "Elegí la condición frente al IVA del cliente." }),
    });
  }
  return z.object({
    ...base,
    tipoDocumento: z.enum(TIPOS_DOCUMENTO, { error: "Elegí el tipo de documento del cliente." }),
    numeroDocumento: z
      .string()
      .transform((t) => t.replace(/\D/g, ""))
      .pipe(z.string().regex(/^\d{7,11}$/, "El documento del cliente tiene que tener entre 7 y 11 números.")),
  });
}
export type DatosClienteNv = z.output<ReturnType<typeof datosClienteNvSchema>>;

/** Campos del cliente que muestra el formulario, como texto (precargados de la ficha). */
export const CAMPOS_CLIENTE_NV = [
  "direccion",
  "localidad",
  "codigoPostal",
  "provincia",
  "telefono",
  "cuit",
  "condicionIva",
  "tipoDocumento",
  "numeroDocumento",
] as const;
export type CampoClienteNv = (typeof CAMPOS_CLIENTE_NV)[number];

/** "aaaa-mm-dd" que existe en el calendario (no 2026-02-30), entre 2000 y 2100. */
export function esFechaReal(iso: string): boolean {
  const [a, m, d] = iso.split("-").map(Number);
  if (!(a >= 2000 && a <= 2100)) return false;
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
}

export const notaVentaSchema = z.object({
  presupuestoId: z.number().int().positive(),
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida.")
    .refine(esFechaReal, "Fecha inválida."),
  condicionVenta: z.string().trim().min(1, "Falta la condición de venta.").max(60),
  condicionEntrega: z.string().trim().min(1, "Falta la condición de entrega.").max(80),
  observaciones: z.string().trim().max(500, "Las observaciones pueden tener hasta 500 caracteres."),
  renglones: renglonesSchema,
  /** Datos del cliente tal cual los cargo el usuario; el servidor los valida con `datosClienteNvSchema`. */
  cliente: z.record(z.string(), z.string()),
});
export type NotaVentaPayload = z.input<typeof notaVentaSchema>;
export type NotaVentaDatos = z.output<typeof notaVentaSchema>;

// --- Modificacion de una nota emitida (ajuste por lo producido) --------------

/** Lo que se puede cambiar de una nota emitida: todo menos el presupuesto y el cliente. */
export const edicionNotaVentaSchema = notaVentaSchema.omit({ presupuestoId: true, cliente: true }).extend({
  notaId: z.number().int().positive(),
});
export type EdicionNotaVentaPayload = z.input<typeof edicionNotaVentaSchema>;
export type EdicionNotaVentaDatos = z.output<typeof edicionNotaVentaSchema>;

export type SugerenciaCantidad = { cantidad: number; origen: "remitido" | "producido" };

/**
 * Cantidad a cobrar segun la OT del renglon ("se cobra la cantidad entregada"):
 * lo remitido o, sin remitos, lo producido en la ultima etapa cuando ya
 * terminaron todas. En una OT de bobinas la cantidad del remito son kg (no
 * unidades): solo sirve para un renglon en kg. Si algun remito no trae el dato
 * que hace falta, no se sugiere nada (la suma quedaria corta).
 */
export function cantidadSugeridaNv(
  unidad: (typeof UNIDADES_NOTA_VENTA)[number],
  remitos: readonly { cantidad: number | null; kg: number | null }[],
  etapas: readonly { orden: number; estado: string; producido: number | null; unidadProducido: string | null }[],
  bobina = false,
): SugerenciaCantidad | null {
  if (remitos.length > 0) {
    if (bobina && unidad === "Unid") return null;
    const dato = (r: { cantidad: number | null; kg: number | null }) => (unidad === "Kg" ? (bobina ? (r.cantidad ?? r.kg) : r.kg) : r.cantidad);
    if (remitos.some((r) => dato(r) === null)) return null;
    const remitido = remitos.reduce((acc, r) => acc + (dato(r) ?? 0), 0);
    return remitido > 0 ? { cantidad: Math.round(remitido * 1000) / 1000, origen: "remitido" } : null;
  }
  if (etapas.length === 0 || etapas.some((e) => e.estado !== "terminada")) return null;
  const ultima = [...etapas].sort((a, b) => b.orden - a.orden)[0];
  const unidadEtapa = unidad === "Kg" ? "kg" : "unidades";
  if (ultima.unidadProducido === unidadEtapa && ultima.producido !== null && ultima.producido > 0) {
    return { cantidad: ultima.producido, origen: "producido" };
  }
  return null;
}

/** Con nota de venta emitida se factura lo que dice la nota (puede estar ajustada); si no, el presupuesto. */
export function totalAFacturar(totalPresupuesto: number, notas: readonly { estado: string; total: number }[]): number {
  const emitidas = notas.filter((n) => n.estado === "emitida");
  return emitidas.length === 0 ? totalPresupuesto : redondear2(emitidas.reduce((acc, n) => acc + n.total, 0));
}

export type NotaVentaParaHistorial = {
  fecha: string;
  condicionVenta: string;
  condicionEntrega: string;
  observaciones: string | null;
  total: number;
  renglones: { presupuestoItemId: number | null; descripcion: string; cantidad: number; unidad: string; precio: number }[];
};

const fmtImporte = (n: number) => `$ ${n.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtCantidad = (n: number, unidad: string) => `${n.toLocaleString("es-AR", { maximumFractionDigits: 3 })} ${unidad === "Kg" ? "kg" : "u."}`;
const fmtFecha = (iso: string) => iso.split("-").reverse().join("/");

/**
 * Diferencias entre la nota antes y despues de modificarla, ya como texto. Los
 * renglones se emparejan por el item del presupuesto y, los sueltos, por la
 * descripcion.
 */
export function cambiosNotaVenta(antes: NotaVentaParaHistorial, despues: NotaVentaParaHistorial): CambioHistorial[] {
  const cambios: CambioHistorial[] = [];
  const campo = (nombre: string, a: string, d: string) => {
    if (a !== d) cambios.push({ campo: nombre, antes: a, despues: d });
  };
  campo("Fecha", fmtFecha(antes.fecha), fmtFecha(despues.fecha));
  campo("Condición de venta", antes.condicionVenta, despues.condicionVenta);
  campo("Condición de entrega", antes.condicionEntrega, despues.condicionEntrega);
  campo("Observaciones", antes.observaciones ?? "—", despues.observaciones ?? "—");

  type R = NotaVentaParaHistorial["renglones"][number];
  const clave = (r: R) => (r.presupuestoItemId !== null ? `i${r.presupuestoItemId}` : `d${r.descripcion.trim().toLowerCase()}`);
  const previos = new Map(antes.renglones.map((r) => [clave(r), r]));
  const vistos = new Set<string>();
  for (const r of despues.renglones) {
    const k = clave(r);
    const a = previos.get(k);
    vistos.add(k);
    if (!a) {
      cambios.push({ campo: `Renglón agregado: ${r.descripcion}`, antes: "—", despues: `${fmtCantidad(r.cantidad, r.unidad)} x ${fmtImporte(r.precio)}` });
      continue;
    }
    const nombre = r.descripcion.length > 60 ? `${r.descripcion.slice(0, 57)}…` : r.descripcion;
    campo(`${nombre}: descripción`, a.descripcion, r.descripcion);
    campo(`${nombre}: cantidad`, fmtCantidad(a.cantidad, a.unidad), fmtCantidad(r.cantidad, r.unidad));
    campo(`${nombre}: precio`, fmtImporte(a.precio), fmtImporte(r.precio));
  }
  for (const a of antes.renglones) {
    if (!vistos.has(clave(a))) {
      cambios.push({ campo: `Renglón quitado: ${a.descripcion}`, antes: `${fmtCantidad(a.cantidad, a.unidad)} x ${fmtImporte(a.precio)}`, despues: "—" });
    }
  }
  campo("Total", fmtImporte(antes.total), fmtImporte(despues.total));
  return cambios;
}

// --- Importe en letras ("Son Pesos QUINIENTOS SESENTA Y CUATRO MIL ... CON 35/100.-") ---

const UNIDADES = ["", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE"];
const ESPECIALES = ["DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISEIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE"];
const VEINTIS = ["VEINTE", "VEINTIUNO", "VEINTIDOS", "VEINTITRES", "VEINTICUATRO", "VEINTICINCO", "VEINTISEIS", "VEINTISIETE", "VEINTIOCHO", "VEINTINUEVE"];
const DECENAS = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
const CENTENAS = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];

/** 0 a 99. */
function decenas(n: number): string {
  if (n < 10) return UNIDADES[n];
  if (n < 20) return ESPECIALES[n - 10];
  if (n < 30) return VEINTIS[n - 20];
  const u = n % 10;
  return DECENAS[Math.floor(n / 10)] + (u ? ` Y ${UNIDADES[u]}` : "");
}

/** 0 a 999. */
function centenas(n: number): string {
  if (n === 100) return "CIEN";
  const c = Math.floor(n / 100);
  const resto = n % 100;
  return [CENTENAS[c], decenas(resto)].filter(Boolean).join(" ");
}

/** "UNO" se apocopa delante de MIL y MILLONES: "VEINTIUN MIL", "UN MILLON". */
function apocopar(texto: string): string {
  return texto.replace(/VEINTIUNO$/, "VEINTIUN").replace(/UNO$/, "UN");
}

/** Entero no negativo en letras mayusculas, sin tildes (como iPN). */
export function enteroEnLetras(n: number): string {
  if (!Number.isInteger(n) || n < 0) throw new Error("Se espera un entero no negativo.");
  if (n === 0) return "CERO";
  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const resto = n % 1000;
  const partes: string[] = [];
  if (millones > 0) {
    partes.push(millones === 1 ? "UN MILLON" : `${apocopar(enteroEnLetras(millones))} MILLONES`);
  }
  if (miles > 0) partes.push(miles === 1 ? "MIL" : `${apocopar(centenas(miles))} MIL`);
  if (resto > 0) partes.push(centenas(resto));
  return partes.join(" ");
}

/** "Son Pesos QUINIENTOS SESENTA Y CUATRO MIL SESENTA Y OCHO CON 35/100.-" */
export function importeEnLetras(importe: number): string {
  const centavosTotales = Math.round(Math.abs(importe) * 100);
  const enteros = Math.floor(centavosTotales / 100);
  const centavos = centavosTotales % 100;
  return `Son Pesos ${enteroEnLetras(enteros)} CON ${String(centavos).padStart(2, "0")}/100.-`;
}
