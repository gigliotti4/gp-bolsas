import {
  CONDICIONES,
  PricingError,
  type Condicion,
  type ItemEntrada,
  type OpcionesCalculo,
  type ResultadoItem,
  type Tarifas,
} from "./types";

/** Busca una tarifa. Si no existe es un error (el Excel mostraba #N/A). */
function buscar(
  tabla: Record<string, number>,
  clave: string,
  que: string,
): number {
  const v = tabla[clave];
  if (v === undefined) {
    throw new PricingError(`${que} "${clave}" no tiene precio cargado.`);
  }
  return v;
}

function positivo(valor: number, nombre: string) {
  if (!Number.isFinite(valor) || valor <= 0) {
    throw new PricingError(`${nombre} debe ser un numero mayor a 0.`);
  }
}

function porCondicion(
  base: number,
  mult: Record<Condicion, number>,
): Record<Condicion, number> {
  const out = {} as Record<Condicion, number>;
  for (const c of CONDICIONES) out[c] = base * mult[c];
  return out;
}

/**
 * Calcula el costo y los precios de un item.
 *
 * Replica la hoja "Calculo" del Excel (columnas AQ..AV y AE..AN de la tabla
 * de totales). Diferencias deliberadas con el Excel:
 *  - El "extra" se suma una sola vez, en todos los items. En el Excel solo
 *    la fila 1 lo sumaba al total.
 *  - Los datos invalidos o las tarifas inexistentes lanzan PricingError en
 *    lugar de devolver "0" o #N/A.
 */
export function calcularItem(
  item: ItemEntrada,
  t: Tarifas,
  opciones: OpcionesCalculo,
): ResultadoItem {
  positivo(item.ancho, "El ancho");
  positivo(item.largo, "El largo");
  positivo(item.micrones, "Los micrones");
  if (item.margen < 0) throw new PricingError("El margen no puede ser negativo.");

  // Kg y unidades por cada 1000 m de film.
  const coef = buscar(t.coefMaterial, item.material, "Coeficiente del material");
  const kg = item.ancho * item.micrones * coef;
  const unid = 100000 / item.largo;

  // Material. Sin factura se suma el IVA de compra al costo.
  const precioKg = buscar(t.precioMaterialKg, item.material, "Material");
  const iva = opciones.conFactura ? 1 : t.ivaMaterial;
  const material = kg * precioKg * iva;

  const fason = kg * (item.ancho <= 20 ? t.fasonMenos20Kg : t.fasonMas20Kg);

  const impresion =
    item.colores > 0
      ? buscar(
          t.impresionPor1000m as Record<string, number>,
          String(item.colores),
          "Impresion de colores:",
        ) * item.caras
      : 0;

  const precioMaster = item.colorMaster
    ? buscar(t.masterKg, item.colorMaster, "Master color")
    : 0;
  const master = precioMaster === 0 ? 0 : kg * item.masterPct * precioMaster;

  const confeccion = item.confeccion
    ? (buscar(t.confeccionPor1000u, item.confeccion, "Confeccion") * unid) / 1000
    : 0;

  // El Excel solo cobraba pegado cuando la confeccion tenia costo.
  const pegado = confeccion === 0 ? 0 : (unid * t.pegadoPor1000u) / 1000;

  const adicionales = item.adicional
    ? buscar(t.adicional, item.adicional, "Adicional")
    : 0;

  const desglose = {
    material,
    fason,
    impresion,
    master,
    confeccion,
    pegado,
    adicionales,
  };
  const subtotal =
    material + fason + impresion + master + confeccion + pegado + adicionales;

  const conMargen = subtotal * (1 + item.margen);
  const costoConMargen = conMargen + item.extra;
  const total = costoConMargen * (1 + t.costoFijo);

  // Por unidad: total / unidades. Por kg: costo con margen (sin costo fijo) / kg.
  const costoUnidad = total / unid;
  const costoKg = costoConMargen / kg;

  return {
    kgPor1000m: kg,
    unidPor1000m: unid,
    desglose,
    subtotal,
    costoConMargen,
    total,
    precioUnidad: porCondicion(costoUnidad, t.multUnidad),
    precioKg: porCondicion(costoKg, t.multKg),
  };
}

/** Precio de venta de un item segun como se vende (unidad o kg) y condicion. */
export function precioVenta(
  r: ResultadoItem,
  unidadVenta: "Unid" | "Kg",
  condicion: Condicion,
): number {
  return unidadVenta === "Unid" ? r.precioUnidad[condicion] : r.precioKg[condicion];
}
