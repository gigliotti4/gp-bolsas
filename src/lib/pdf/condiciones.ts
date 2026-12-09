/**
 * Datos fijos del presupuesto impreso, tomados de la hoja "Presupuesto" del
 * Excel original. Estan en un solo lugar para poder editarlos facil.
 */

export const EMPRESA = {
  nombre: "GP Bolsas",
  lema: "Calidad en Bolsas y envases de polietileno",
  descripcion:
    "Polietileno de Alta y Baja densidad - Impresiones hasta 6 Colores - Calidad, Diseño y Producción.",
  direccion: "SubOficial Perdomo 1856 - Ituzaingó - Buenos Aires",
  telefono: "Tel: (011) 4624-1064 / Whatsapp: +54 9 11 3296-6317",
  emails: "E-Mail: Admin@gpbolsas.com / Ventas@gpbolsas.com",
  /** Datos fiscales del emisor, como los imprime iPN en la nota de venta (y los que usara la etapa 2, emision en ARCA). */
  razonSocial: "MAURO DANIEL UGARTECHE",
  cuit: "20304360810",
  domicilioFiscal: "Suboficial Perdomo 1856",
  localidadFiscal: "C.P.: 1718 - Ituzaingo - Buenos Aires - Argentina",
  condicionIva: "Responsable Inscripto",
} as const;

export const AVISO_NO_VALIDO = "Documento no válido como factura";
export const AVISO_PRECIOS =
  "Los precios están expresados en U$S (Dólares) y $ (Pesos ARG) - NO INCLUYE IVA.";

/** Condiciones comerciales; la validez se completa con la del presupuesto. */
export function condicionesComerciales(validezDias: number): { titulo: string; texto: string }[] {
  return [
    {
      titulo: "IMPORTANTE",
      texto: `Los precios están sujetos a modificaciones por posibles cambios en los precios de la materia prima. Este presupuesto tiene validez de ${validezDias} días. Considerar la tolerancia de los materiales, que pueden variar en +/- 1 cm y +/- 3% en el espesor.`,
    },
    {
      titulo: "COTIZACIÓN",
      texto: "La cantidad de bolsas es aproximada, se cobra la cantidad entregada.",
    },
    {
      titulo: "PLAZO DE ENTREGA",
      texto: "Desde la confirmación del pedido (aprox. 15 días hábiles).",
    },
    {
      titulo: "DESCUENTO",
      texto:
        "El precio se ajusta por dos variantes: por producción impresa sobre un mínimo de 7.000 metros de polietileno; y por forma de pago y retiro de mercadería por cuenta del cliente.",
    },
    {
      titulo: "FORMA DE PAGO",
      texto: "Seña del 50% y resto pago contra entrega.",
    },
  ];
}

/** Remitente fijo de la etiqueta de transporte (hoja "Transporte" del Excel). */
export const REMITENTE_DEFECTO = {
  nombre: "GP Bolsas",
  dni: "",
  localidad: "Ituzaingó - Buenos Aires",
  telefono: "(011) 4624-1064 / 11 3296-6317",
} as const;

export const LEMA_FABRICA = "Fábrica de Bolsas y Envases de Polietileno";
