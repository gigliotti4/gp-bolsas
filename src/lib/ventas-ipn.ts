/**
 * Importacion del historial de ventas de iPN: reporte "Detalle de ventas
 * realizadas", exportado con "Encabezados - Detalles - Valores". Modulo puro:
 * recibe la hoja ya leida (`leerPrimeraHoja`) y arma los comprobantes con sus
 * renglones. El script `scripts/importar-ventas-ipn.ts` lo usa contra la base.
 *
 * Forma del export: dos filas de titulo, la fila de encabezados y despues una
 * fila por comprobante (Referencia = "Encabezado") seguida de sus renglones
 * ("Detalle"). Las filas "Valores" (forma de pago) no se importan. Los numeros
 * vienen con punto decimal y "-" para vacio; las notas de credito, en negativo.
 */

import { normalizarEncabezado } from "./articulos-ipn";

export type ItemVentaIpn = {
  /** "ID de fila": unico por renglon en iPN. */
  idFila: number;
  idArticuloIpn: number | null;
  codigo: string | null;
  descripcion: string | null;
  costo: number | null;
  cantidad: number | null;
  precioUnitario: number | null;
  descuentoUnitario: number | null;
  /** "Subtotal neto gravado". */
  subtotal: number | null;
  alicuota: number | null;
};

export type VentaIpn = {
  /** "ID operación": unico por comprobante en iPN. */
  idOperacion: number;
  idTransaccion: number | null;
  sucursal: string | null;
  /** AAAA-MM-DD. */
  fecha: string;
  /** "AAAA-MM-DD hh:mm:ss", hora de la fabrica. */
  fechaCarga: string | null;
  tipo: string;
  puntoVenta: number;
  numero: number;
  tipoAsociado: string | null;
  numeroAsociado: string | null;
  notaVenta: string | null;
  clienteIdIpn: number | null;
  clienteCodigo: string | null;
  razonSocial: string | null;
  /** Solo digitos; en iPN puede venir rotulado "DNI" aunque sea un CUIT. */
  documento: string | null;
  condicionIva: string | null;
  vendedor: string | null;
  condicionVenta: string | null;
  condicionEntrega: string | null;
  listaPrecios: string | null;
  vencimiento: string | null;
  cae: string | null;
  neto: number;
  iva105: number;
  iva21: number;
  /** Percepciones IIBB + IVA RG 5323 + conceptos no gravados + exportacion. */
  otros: number;
  total: number;
  moneda: string | null;
  tipoCambio: number | null;
  usuario: string | null;
  observaciones: string | null;
  items: ItemVentaIpn[];
};

export type ResumenVentasIpn = {
  filas: number;
  comprobantes: number;
  renglones: number;
  porTipo: Record<string, number>;
  /** Neto por cuenta A/B segun `cuentaDeTipo`, para comparar con el reporte de iPN filtrado por cuenta. */
  netoPorCuenta: Record<CuentaIpn, number>;
  desde: string | null;
  hasta: string | null;
  descartadas: { fila: number; motivo: string }[];
  /** Comprobantes cuyo total no cierra o cuyos renglones no suman el neto (se importan igual). */
  advertencias: { fila: number; motivo: string }[];
  /** Filas con otra Referencia (por ejemplo "Valores"), que no se importan. */
  ignoradas: Record<string, number>;
};

export type CuentaIpn = "A" | "B";

/**
 * Cuenta corriente a la que va un comprobante. Inferido del relevamiento: las
 * facturas y notas con letra (con CAE) van a la cuenta A; remitos y notas
 * internas (sin IVA) a la B. Confirmar con el dueno antes de usarlo para saldos.
 */
export function cuentaDeTipo(tipo: string): CuentaIpn {
  return TIPOS_CUENTA_B.includes(tipo.toUpperCase()) ? "B" : "A";
}

/** Tipos de comprobante que van a la cuenta B (ver `cuentaDeTipo`). */
export const TIPOS_CUENTA_B: readonly string[] = ["RE", "NC", "ND", "NCI", "NDI"];

/** Nombre legible del tipo de comprobante de iPN. */
export const NOMBRE_TIPO_IPN: Record<string, string> = {
  FCA: "Factura A",
  FCB: "Factura B",
  NCA: "Nota de crédito A",
  NCB: "Nota de crédito B",
  NDA: "Nota de débito A",
  NDB: "Nota de débito B",
  RE: "Remito",
  NC: "Nota de crédito interna",
  ND: "Nota de débito interna",
  NCI: "Nota de crédito interna",
  NDI: "Nota de débito interna",
};

/** 3, 1463 -> "0003-00001463", como lo muestra iPN. */
export function formatoComprobante(puntoVenta: number, numero: number): string {
  return `${String(puntoVenta).padStart(4, "0")}-${String(numero).padStart(8, "0")}`;
}

/** "2026-11" (input type=month) valido o null. */
export function mesValido(texto: unknown): string | null {
  return typeof texto === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(texto) ? texto : null;
}

/** Primer dia del mes y primer dia del mes siguiente: rango [desde, hasta) para filtrar por fecha. */
export function rangoDeMes(mes: string): { desde: string; hasta: string } {
  const [a, m] = mes.split("-").map(Number);
  const siguiente = m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, "0")}`;
  return { desde: `${mes}-01`, hasta: `${siguiente}-01` };
}

/** "538106.36" -> 538106.36; "", "-" o no numerico -> null. */
export function numeroExport(texto: string | undefined): number | null {
  const s = (texto ?? "").trim();
  if (s === "" || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function entero(texto: string | undefined): number | null {
  const n = numeroExport(texto);
  return n !== null && Number.isInteger(n) ? n : null;
}

/** "27/11/2026" -> "2026-11-27"; con hora -> "2026-11-27 17:55:06"; invalido -> null. */
export function fechaExport(texto: string | undefined): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec((texto ?? "").trim());
  if (!m) return null;
  const [, d, mes, a, h, min, s] = m;
  const dia = `${a}-${mes.padStart(2, "0")}-${d.padStart(2, "0")}`;
  return h === undefined ? dia : `${dia} ${h.padStart(2, "0")}:${min}:${s ?? "00"}`;
}

/** "0003-00001463" -> { puntoVenta: 3, numero: 1463 }. */
export function parsearNumeroComprobante(texto: string | undefined): { puntoVenta: number; numero: number } | null {
  const m = /^(\d{1,5})-(\d{1,8})$/.exec((texto ?? "").trim());
  return m ? { puntoVenta: Number(m[1]), numero: Number(m[2]) } : null;
}

/** Texto limpio; vacio, "-" o "No hay comprobante asociado" -> null. */
function textoExport(texto: string | undefined): string | null {
  const s = (texto ?? "").replace(/\s+/g, " ").trim();
  return s === "" || s === "-" || /^no hay comprobante asociado$/i.test(s) ? null : s;
}

/** Indice de la fila de encabezados: la primera cuya primera celda es "Referencia". */
export function filaDeEncabezados(tabla: string[][]): number {
  return tabla.findIndex((f) => normalizarEncabezado(f[0] ?? "") === "referencia");
}

const REQUERIDAS = ["referencia", "id operacion", "id de fila", "fecha de comprobante", "tipo comprob", "nro comprobante", "total comprobante"] as const;

export function interpretarVentasIpn(tabla: string[][]): { ventas: VentaIpn[]; resumen: ResumenVentasIpn } {
  const resumen: ResumenVentasIpn = {
    filas: 0,
    comprobantes: 0,
    renglones: 0,
    porTipo: {},
    netoPorCuenta: { A: 0, B: 0 },
    desde: null,
    hasta: null,
    descartadas: [],
    advertencias: [],
    ignoradas: {},
  };
  const inicio = filaDeEncabezados(tabla);
  if (inicio < 0) throw new Error('No se encontró la fila de encabezados ("Referencia"). ¿Es el export de "Detalle de ventas realizadas"?');
  const indice = new Map<string, number>();
  tabla[inicio].forEach((h, i) => {
    const k = normalizarEncabezado(h);
    if (k !== "" && !indice.has(k)) indice.set(k, i);
  });
  const faltan = REQUERIDAS.filter((c) => !indice.has(c));
  if (faltan.length > 0) throw new Error(`Faltan columnas en el export: ${faltan.join(", ")}.`);

  const ventas: VentaIpn[] = [];
  const porOperacion = new Map<number, VentaIpn>();
  const filaDeVenta = new Map<VentaIpn, number>();
  const filasItem = new Set<number>();

  for (let i = inicio + 1; i < tabla.length; i++) {
    const fila = tabla[i];
    const nroFila = i + 1;
    const v = (col: string) => {
      const j = indice.get(col);
      return j === undefined ? "" : (fila[j] ?? "");
    };
    const ref = normalizarEncabezado(v("referencia"));
    if (ref === "") continue;
    resumen.filas++;
    const idOperacion = entero(v("id operacion"));

    if (ref === "encabezado") {
      const comp = parsearNumeroComprobante(v("nro comprobante"));
      const fecha = fechaExport(v("fecha de comprobante"));
      const tipo = textoExport(v("tipo comprob"));
      const total = numeroExport(v("total comprobante"));
      const motivo =
        idOperacion === null ? "Sin ID de operación." :
        porOperacion.has(idOperacion) ? `ID de operación repetido: ${idOperacion}.` :
        tipo === null ? "Sin tipo de comprobante." :
        comp === null ? `Número de comprobante inválido: "${v("nro comprobante")}".` :
        fecha === null ? `Fecha inválida: "${v("fecha de comprobante")}".` :
        total === null ? "Sin total." : null;
      if (motivo !== null || idOperacion === null || tipo === null || comp === null || fecha === null || total === null) {
        resumen.descartadas.push({ fila: nroFila, motivo: motivo ?? "Fila inválida." });
        continue;
      }
      const otros = ["iva rg 5323/2023", "perc iibb", "con no gr", "exportacion"].reduce((s, c) => s + (numeroExport(v(c)) ?? 0), 0);
      const venta: VentaIpn = {
        idOperacion,
        idTransaccion: entero(v("id transaccion")),
        sucursal: textoExport(v("sucursal")),
        fecha,
        fechaCarga: fechaExport(v("fecha de carga")),
        tipo: tipo.toUpperCase(),
        puntoVenta: comp.puntoVenta,
        numero: comp.numero,
        tipoAsociado: textoExport(v("tipo comprob asociado")),
        numeroAsociado: textoExport(v("nro comprobante asociado")),
        notaVenta: textoExport(v("nro de nota de venta")),
        clienteIdIpn: entero(v("id cliente")),
        clienteCodigo: textoExport(v("codigo del cliente")),
        razonSocial: textoExport(v("razon social")),
        documento: textoExport(v("numero de documento identificatorio"))?.replace(/\D/g, "") || null,
        condicionIva: textoExport(v("cond iva")),
        vendedor: textoExport(v("vendedor")),
        condicionVenta: textoExport(v("condicion de venta")),
        condicionEntrega: textoExport(v("condicion de entrega")),
        listaPrecios: textoExport(v("lista de precios")),
        vencimiento: fechaExport(v("vencimiento")),
        cae: textoExport(v("cae")),
        neto: numeroExport(v("neto gravado comprobante")) ?? 0,
        iva105: numeroExport(v("iva 105")) ?? 0,
        iva21: numeroExport(v("iva 21")) ?? 0,
        otros,
        total,
        moneda: textoExport(v("moneda")),
        tipoCambio: numeroExport(v("tipo de cambio")),
        usuario: textoExport(v("usuario")),
        observaciones: textoExport(v("observaciones")),
        items: [],
      };
      ventas.push(venta);
      porOperacion.set(idOperacion, venta);
      filaDeVenta.set(venta, nroFila);
      continue;
    }

    if (ref === "detalle") {
      const venta = idOperacion !== null ? porOperacion.get(idOperacion) : undefined;
      const idFila = entero(v("id de fila"));
      const motivo =
        venta === undefined ? `Renglón sin comprobante (ID de operación ${v("id operacion") || "vacío"}).` :
        idFila === null ? "Renglón sin ID de fila." :
        filasItem.has(idFila) ? `ID de fila repetido: ${idFila}.` : null;
      if (motivo !== null || venta === undefined || idFila === null) {
        resumen.descartadas.push({ fila: nroFila, motivo: motivo ?? "Renglón inválido." });
        continue;
      }
      filasItem.add(idFila);
      venta.items.push({
        idFila,
        idArticuloIpn: entero(v("id articulo")),
        codigo: textoExport(v("codigo")),
        descripcion: textoExport(v("descripcion")),
        costo: numeroExport(v("costo")),
        cantidad: numeroExport(v("cantidad")),
        precioUnitario: numeroExport(v("precio unitario")),
        descuentoUnitario: numeroExport(v("descuento unitario")),
        subtotal: numeroExport(v("subtotal neto gravado")),
        alicuota: numeroExport(v("alicuota iva")),
      });
      continue;
    }

    const etiqueta = v("referencia").trim();
    resumen.ignoradas[etiqueta] = (resumen.ignoradas[etiqueta] ?? 0) + 1;
  }

  for (const venta of ventas) {
    const fila = filaDeVenta.get(venta) ?? 0;
    const suma = venta.neto + venta.iva105 + venta.iva21 + venta.otros;
    if (Math.abs(suma - venta.total) > 0.05) {
      resumen.advertencias.push({ fila, motivo: `${venta.tipo} ${venta.puntoVenta}-${venta.numero}: neto + impuestos (${suma.toFixed(2)}) no da el total (${venta.total.toFixed(2)}).` });
    }
    if (venta.items.length === 0) {
      resumen.advertencias.push({ fila, motivo: `${venta.tipo} ${venta.puntoVenta}-${venta.numero}: sin renglones.` });
    } else {
      const renglones = venta.items.reduce((s, it) => s + (it.subtotal ?? 0), 0);
      if (Math.abs(renglones - venta.neto) > 1) {
        resumen.advertencias.push({ fila, motivo: `${venta.tipo} ${venta.puntoVenta}-${venta.numero}: los renglones suman ${renglones.toFixed(2)} y el neto es ${venta.neto.toFixed(2)}.` });
      }
    }
    resumen.porTipo[venta.tipo] = (resumen.porTipo[venta.tipo] ?? 0) + 1;
    resumen.netoPorCuenta[cuentaDeTipo(venta.tipo)] += venta.neto;
    resumen.renglones += venta.items.length;
    if (resumen.desde === null || venta.fecha < resumen.desde) resumen.desde = venta.fecha;
    if (resumen.hasta === null || venta.fecha > resumen.hasta) resumen.hasta = venta.fecha;
  }
  resumen.comprobantes = ventas.length;
  return { ventas, resumen };
}
