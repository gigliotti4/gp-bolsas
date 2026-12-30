import {
  CONDICIONES,
  adicionalesExtra,
  categoriaDe,
  METROS_POR_DEFECTO,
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
  // hasOwn: una clave como "constructor" no debe leer el prototipo del objeto.
  const v = Object.hasOwn(tabla, clave) ? tabla[clave] : undefined;
  if (v === undefined || !Number.isFinite(v)) {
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
 *  - El "extra" (pesos) se suma al costo con margen de cada 1000 m de film,
 *    como en el Excel, en todos los items: el precio por unidad o kg lo
 *    reparte. No es un importe que se sume una sola vez al total.
 *  - Los datos invalidos o las tarifas inexistentes lanzan PricingError en
 *    lugar de devolver "0" o #N/A.
 */
export function calcularItem(
  item: ItemEntrada,
  t: Tarifas,
  opciones: OpcionesCalculo,
): ResultadoItem {
  // La bolsa lleva largo. La bobina puede no tenerlo (tubo, lamina) y se vende
  // por kilo o por unidad; por unidad, la unidad es la bobina (sus metros).
  const bobina = categoriaDe(item) === "bobina";
  positivo(item.ancho, "El ancho");
  if (!bobina || item.largo !== 0) positivo(item.largo, "El largo");
  positivo(item.micrones, "Los micrones");
  if (item.metrosBobina !== undefined && item.metrosBobina < 0) throw new PricingError("Los metros por bobina no pueden ser negativos.");
  if (item.margen < 0) throw new PricingError("El margen no puede ser negativo.");

  // Kg y unidades por cada 1000 m de film. La confeccion se cobra por bolsa;
  // la unidad de venta es la bolsa o, en una bobina con sus metros, la bobina.
  // El coeficiente es el de un tubo (dos capas); la lamina es una sola capa,
  // como en la OT. Abierto al medio salen dos bolsas por ancho de film.
  const coef = buscar(t.coefMaterial, item.material, "Coeficiente del material");
  const kg = item.ancho * item.micrones * coef * (item.tipo === "Lamina" ? 0.5 : 1);
  // La lamina cortada se cobra como en el Excel, con los kg del tubo del mismo ancho (decidido por el
  // dueño el 2026-12-30). El peso (`kgPor1000m`) sigue siendo el real; la bobina de lamina no cambia.
  const kgCobrados = item.tipo === "Lamina" && !bobina ? kg * 2 : kg;
  const bolsas = item.largo > 0 ? (100000 / item.largo) * (item.abiertoMedio ? 2 : 1) : 0;
  const bobinas = bobina && item.metrosBobina ? 1000 / item.metrosBobina : 0;
  const unid = bobinas > 0 ? bobinas : bolsas;
  if (item.unidadVenta === "Unid" && unid === 0) {
    throw new PricingError("Para vender la bobina por unidad cargá los metros por bobina.");
  }

  // Material. Sin factura se suma el IVA de compra al costo.
  const precioKg = buscar(t.precioMaterialKg, item.material, "Material");
  const iva = opciones.conFactura ? 1 : t.ivaMaterial;
  const material = kgCobrados * precioKg * iva;

  const fason = kgCobrados * (item.ancho <= 20 ? t.fasonMenos20Kg : t.fasonMas20Kg);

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
  const master = precioMaster === 0 ? 0 : kgCobrados * item.masterPct * precioMaster;

  const confeccion = item.confeccion
    ? (buscar(t.confeccionPor1000u, item.confeccion, "Confeccion") * bolsas) / 1000
    : 0;

  // El Excel solo cobraba pegado cuando la confeccion tenia costo.
  const pegado = confeccion === 0 ? 0 : (bolsas * t.pegadoPor1000u) / 1000;

  // La confeccion principal (adicional) mas los extras: perforacion, pega, ultrasonido, refilado.
  const adicionales =
    (item.adicional ? buscar(t.adicional, item.adicional, "Adicional") : 0) +
    adicionalesExtra(item).reduce((acc, clave) => acc + buscar(t.adicional, clave, "Adicional"), 0);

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

  // Por unidad: total / unidades. Por kg: costo con margen (sin costo fijo) / kgCobrados.
  const costoUnidad = unid === 0 ? 0 : total / unid;
  const costoKg = costoConMargen / kgCobrados;

  // Cantidad para los metros a producir, como la columna "Aprox" del Excel.
  const metros = item.metros !== undefined && item.metros > 0 ? item.metros : METROS_POR_DEFECTO;
  const cantidadSugerida =
    item.unidadVenta === "Unid" ? Math.round((unid * metros) / 1000) : Math.round((kg * metros) / 100) / 10;

  return {
    kgPor1000m: kg,
    unidPor1000m: unid,
    desglose,
    subtotal,
    costoConMargen,
    total,
    precioUnidad: porCondicion(costoUnidad, t.multUnidad),
    precioKg: porCondicion(costoKg, t.multKg),
    cantidadSugerida,
    polimero: costoPolimero(item, t),
  };
}

/** Desperdicio del polimero: 1,5 cm de cada lado (hoja Polimero, "+3" en ancho y largo). */
const DESPERDICIO_POLIMERO_CM = 3;

/**
 * Polimero de impresion (hoja Polimero del Excel): (ancho + 3) x (largo + 3)
 * cm2 del diseño, un polimero por color y por cara, al precio del cm2. Se
 * cobra aparte del precio y por unica vez. 0 si no se imprime o no hay medida.
 */
export function costoPolimero(item: Pick<ItemEntrada, "colores" | "caras" | "polimero">, t: Pick<Tarifas, "polimeroCm2">): number {
  const d = item.polimero;
  if (!d || item.colores <= 0 || !(d.ancho > 0) || !(d.largo > 0)) return 0;
  const cm2 = (d.ancho + DESPERDICIO_POLIMERO_CM) * (d.largo + DESPERDICIO_POLIMERO_CM);
  return cm2 * item.colores * Math.max(1, item.caras) * t.polimeroCm2;
}

/** Precio de venta de un item segun como se vende (unidad o kg) y condicion. */
export function precioVenta(
  r: ResultadoItem,
  unidadVenta: "Unid" | "Kg",
  condicion: Condicion,
): number {
  return unidadVenta === "Unid" ? r.precioUnidad[condicion] : r.precioKg[condicion];
}
