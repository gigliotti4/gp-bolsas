import { CONDICIONES_IVA, type Cliente, type NuevoCliente } from "@/db/schema";
import { CANALES_VENTA } from "./canales";
import { normalizarCuit, validarCuit } from "./cuit";

/**
 * Campos editables del cliente. De esta lista salen el formulario, la
 * validacion y la fila que se guarda, asi agregar un campo es tocar un solo
 * lugar (mas la columna en schema.ts).
 */
export type TipoCampo =
  | "texto"
  | "area"
  | "email"
  | "tel"
  | "numero"
  | "entero"
  | "pct"
  | "fecha"
  | "bool"
  | "cuit"
  | "iva"
  | "vendedor"
  | "canal"
  | "documento";

type ClaveCampo = Exclude<keyof Cliente, "id" | "activo" | "creadoEn">;

export interface Campo {
  k: ClaveCampo;
  etiqueta: string;
  tipo: TipoCampo;
  requerido?: boolean;
  /** Ocupa el ancho completo del formulario. */
  ancho?: boolean;
}

export interface Seccion {
  titulo: string;
  campos: Campo[];
}

export const TIPOS_DOCUMENTO = ["CUIT", "CUIL", "DNI"] as const;

export const SECCIONES: Seccion[] = [
  {
    titulo: "Datos principales",
    campos: [
      { k: "razonSocial", etiqueta: "Razón social / nombre *", tipo: "texto", requerido: true, ancho: true },
      { k: "nombreFantasia", etiqueta: "Nombre de fantasía", tipo: "texto" },
      { k: "codigo", etiqueta: "Código de cliente", tipo: "texto" },
      { k: "condicionIva", etiqueta: "Condición frente al IVA", tipo: "iva" },
      { k: "cuit", etiqueta: "CUIT / CUIL (para facturar)", tipo: "cuit" },
      { k: "tipoDocumento", etiqueta: "Tipo de documento", tipo: "documento" },
      { k: "numeroDocumento", etiqueta: "Número de documento", tipo: "texto" },
      { k: "sexo", etiqueta: "Sexo", tipo: "texto" },
      { k: "fechaNacimiento", etiqueta: "Fecha de nacimiento / inicio de actividades", tipo: "fecha" },
      { k: "vendedorId", etiqueta: "Vendedor asignado", tipo: "vendedor" },
      { k: "canal", etiqueta: "Canal por el que llegó (define la comisión)", tipo: "canal" },
    ],
  },
  {
    titulo: "Contacto",
    campos: [
      { k: "telefono", etiqueta: "Teléfono", tipo: "tel" },
      { k: "telefono2", etiqueta: "Teléfono 2", tipo: "tel" },
      { k: "email", etiqueta: "Email", tipo: "email" },
      { k: "emailFiscal", etiqueta: "Email fiscal", tipo: "email" },
      { k: "emailComprobantes", etiqueta: "Email de envío de comprobantes", tipo: "email" },
      { k: "sitioWeb", etiqueta: "Sitio web", tipo: "texto" },
      { k: "contacto", etiqueta: "Contacto de ventas", tipo: "texto" },
      { k: "contactoVentasTelefono", etiqueta: "Teléfono contacto de ventas", tipo: "tel" },
      { k: "contactoVentasEmail", etiqueta: "Email contacto de ventas", tipo: "email" },
      { k: "contactoAdmNombre", etiqueta: "Contacto administrativo", tipo: "texto" },
      { k: "contactoAdmTelefono", etiqueta: "Teléfono contacto administrativo", tipo: "tel" },
      { k: "contactoAdmEmail", etiqueta: "Email contacto administrativo", tipo: "email" },
    ],
  },
  {
    titulo: "Dirección comercial",
    campos: [
      { k: "direccion", etiqueta: "Dirección", tipo: "texto", ancho: true },
      { k: "localidad", etiqueta: "Localidad", tipo: "texto" },
      { k: "codigoPostal", etiqueta: "Código postal", tipo: "texto" },
      { k: "provincia", etiqueta: "Provincia", tipo: "texto" },
      { k: "pais", etiqueta: "País", tipo: "texto" },
    ],
  },
  {
    titulo: "Dirección fiscal",
    campos: [
      { k: "direccionFiscal", etiqueta: "Dirección fiscal", tipo: "texto", ancho: true },
      { k: "localidadFiscal", etiqueta: "Localidad fiscal", tipo: "texto" },
      { k: "cpFiscal", etiqueta: "Código postal fiscal", tipo: "texto" },
      { k: "provinciaFiscal", etiqueta: "Provincia fiscal", tipo: "texto" },
      { k: "jurisdiccion", etiqueta: "Jurisdicción", tipo: "texto" },
    ],
  },
  {
    titulo: "Condiciones comerciales",
    campos: [
      { k: "listaPrecios", etiqueta: "Lista de precios", tipo: "texto" },
      { k: "condicionVenta", etiqueta: "Condición de venta", tipo: "texto" },
      { k: "condicionEntrega", etiqueta: "Condición de entrega", tipo: "texto" },
      { k: "transporte", etiqueta: "Transporte", tipo: "texto" },
      { k: "descuento", etiqueta: "Descuento asignado (%)", tipo: "pct" },
      { k: "calificacion", etiqueta: "Calificación", tipo: "texto" },
      { k: "tipoRelacion", etiqueta: "Tipo de relación", tipo: "texto" },
      { k: "tipoCliente", etiqueta: "Tipo de cliente", tipo: "texto" },
      { k: "sucursal", etiqueta: "Sucursal", tipo: "texto" },
      { k: "ejecutivoCuenta", etiqueta: "Ejecutivo de cuenta", tipo: "texto" },
      { k: "cobrador", etiqueta: "Cobrador", tipo: "texto" },
    ],
  },
  {
    titulo: "Cuenta corriente y cobranza",
    campos: [
      { k: "creditoMaximo", etiqueta: "Monto máx. crédito", tipo: "numero" },
      { k: "creditoMaximoB", etiqueta: "Monto máx. crédito B", tipo: "numero" },
      { k: "saldo", etiqueta: "Saldo", tipo: "numero" },
      { k: "saldoB", etiqueta: "Saldo B", tipo: "numero" },
      { k: "saldoTotal", etiqueta: "Saldo total", tipo: "numero" },
      { k: "pendienteCobro", etiqueta: "Pendiente de cobro", tipo: "numero" },
      { k: "pendienteCobroB", etiqueta: "Pendiente de cobro B", tipo: "numero" },
      { k: "pendienteCobroTotal", etiqueta: "Pendiente de cobro total", tipo: "numero" },
      { k: "fechaUltimaVenta", etiqueta: "Fecha última venta", tipo: "fecha" },
      { k: "fechaUltimaVentaB", etiqueta: "Fecha última venta B", tipo: "fecha" },
      { k: "cuentaImputar", etiqueta: "Cuenta a imputar", tipo: "texto" },
      { k: "tipoPago", etiqueta: "Tipo de pago", tipo: "texto" },
      { k: "metodoPago", etiqueta: "Método de pago", tipo: "texto" },
      { k: "banco", etiqueta: "Banco", tipo: "texto" },
    ],
  },
  {
    titulo: "Datos impositivos",
    campos: [
      { k: "fechaInicioActividades", etiqueta: "Fecha inicio de actividades", tipo: "fecha" },
      { k: "nroIibb", etiqueta: "Número de inscripción IIBB", tipo: "texto" },
      { k: "condicionIibb", etiqueta: "Condición de inscripción en IIBB", tipo: "texto" },
      { k: "excluidoRg5329", etiqueta: "Excluido de la RG 5329/2023", tipo: "bool" },
      { k: "motivoExclusion", etiqueta: "Motivo de exclusión", tipo: "texto" },
      { k: "excluidoDesde", etiqueta: "Excluido desde", tipo: "fecha" },
      { k: "excluidoHasta", etiqueta: "Excluido hasta", tipo: "fecha" },
    ],
  },
  {
    titulo: "Sistema anterior",
    campos: [
      { k: "idExterno", etiqueta: "ID en el sistema anterior", tipo: "entero" },
      { k: "fechaAltaOrigen", etiqueta: "Fecha de alta", tipo: "fecha" },
      { k: "usuarioAltaOrigen", etiqueta: "Usuario que lo dio de alta", tipo: "texto" },
      { k: "fechaEdicionOrigen", etiqueta: "Fecha última edición", tipo: "fecha" },
      { k: "usuarioEdicionOrigen", etiqueta: "Usuario última edición", tipo: "texto" },
    ],
  },
  {
    titulo: "Observaciones",
    campos: [{ k: "notas", etiqueta: "Observaciones", tipo: "area", ancho: true }],
  },
];

export const CAMPOS: Campo[] = SECCIONES.flatMap((s) => s.campos);

/** "15.000,50" -> 15000.5 ; "15000.5" -> 15000.5 ; "15.000" -> 15000. Vacio -> null. */
export function parsearNumero(texto: string): number | null {
  let s = texto.trim().replace(/\s|\$/g, "");
  if (s === "") return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Acepta "dd/mm/aaaa" o "aaaa-mm-dd" y devuelve "aaaa-mm-dd". Vacio -> null. */
export function parsearFecha(texto: string): string | null {
  const s = texto.trim();
  if (s === "") return null;
  let a: number, m: number, d: number;
  const dmy = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (dmy) [d, m, a] = [Number(dmy[1]), Number(dmy[2]), Number(dmy[3])];
  else if (iso) [a, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else return "invalida";
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return "invalida";
  return `${a}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const esEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

/** Valor de un campo para mostrarlo en el formulario. */
export function valorFormulario(c: Campo, cliente: Cliente | undefined): string {
  const v = cliente?.[c.k];
  if (v === null || v === undefined) return "";
  if (c.tipo === "pct") return String(Math.round(Number(v) * 10000) / 100);
  if (c.tipo === "bool") return v ? "on" : "";
  return String(v);
}

export type ResultadoParseo =
  | { ok: true; fila: Omit<NuevoCliente, "id" | "activo" | "creadoEn"> }
  | { ok: false; errores: Record<string, string> };

/**
 * Convierte los textos del formulario en la fila a guardar.
 * `vendedoresValidos` son los ids de vendedor que se pueden asignar.
 */
export function parsearCliente(
  crudo: Record<string, string>,
  vendedoresValidos: Set<number>,
): ResultadoParseo {
  const errores: Record<string, string> = {};
  const fila: Record<string, unknown> = {};

  for (const c of CAMPOS) {
    const v = (crudo[c.k] ?? "").trim();
    switch (c.tipo) {
      case "bool":
        fila[c.k] = v === "on" || v === "true";
        break;
      case "numero":
      case "pct":
      case "entero": {
        const n = parsearNumero(v);
        if (n !== null && Number.isNaN(n)) errores[c.k] = "Ingresá un número.";
        else if (c.tipo === "entero" && n !== null && !Number.isInteger(n))
          errores[c.k] = "Ingresá un número entero.";
        else fila[c.k] = n === null ? null : c.tipo === "pct" ? n / 100 : n;
        break;
      }
      case "fecha": {
        const f = parsearFecha(v);
        if (f === "invalida") errores[c.k] = "Fecha inválida (dd/mm/aaaa).";
        else fila[c.k] = f;
        break;
      }
      case "email":
        if (v !== "" && !esEmail(v)) errores[c.k] = "El email no es válido.";
        else fila[c.k] = v || null;
        break;
      case "cuit":
        if (v !== "" && !validarCuit(v))
          errores[c.k] = "El CUIT no es válido (revisá el dígito verificador).";
        else fila[c.k] = v === "" ? null : normalizarCuit(v);
        break;
      case "iva":
        if (v !== "" && !(CONDICIONES_IVA as readonly string[]).includes(v))
          errores[c.k] = "Condición de IVA inválida.";
        else fila[c.k] = v || null;
        break;
      case "canal":
        if (v !== "" && !(CANALES_VENTA as readonly string[]).includes(v)) errores[c.k] = "Canal inválido.";
        else fila[c.k] = v || null;
        break;
      case "documento":
        if (v !== "" && !(TIPOS_DOCUMENTO as readonly string[]).includes(v))
          errores[c.k] = "Tipo de documento inválido.";
        else fila[c.k] = v || null;
        break;
      case "vendedor": {
        const id = v === "" ? null : Number(v);
        if (id !== null && !vendedoresValidos.has(id)) errores[c.k] = "Vendedor inválido.";
        else fila[c.k] = id;
        break;
      }
      default:
        if (c.requerido && v.length < 2) errores[c.k] = "Ingresá la razón social o el nombre.";
        else fila[c.k] = v || null;
    }
  }

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return { ok: true, fila: fila as Omit<NuevoCliente, "id" | "activo" | "creadoEn"> };
}
