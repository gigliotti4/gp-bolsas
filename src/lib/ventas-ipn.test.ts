import { describe, expect, it } from "vitest";
import {
  cuentaDeTipo,
  fechaExport,
  formatoComprobante,
  interpretarVentasIpn,
  mesValido,
  numeroExport,
  parsearNumeroComprobante,
  rangoDeMes,
} from "./ventas-ipn";

describe("helpers de la pantalla de ventas", () => {
  it("formatea el numero como iPN", () => {
    expect(formatoComprobante(3, 1463)).toBe("0003-00001463");
  });

  it("valida meses y arma el rango, con cambio de año", () => {
    expect(mesValido("2026-11")).toBe("2026-11");
    expect(mesValido("2026-13")).toBeNull();
    expect(mesValido(undefined)).toBeNull();
    expect(rangoDeMes("2026-11")).toEqual({ desde: "2026-11-01", hasta: "2026-12-01" });
    expect(rangoDeMes("2025-12")).toEqual({ desde: "2025-12-01", hasta: "2026-01-01" });
  });
});

/** Encabezados tal cual los escribe iPN (con tildes y puntos). */
const ENC = [
  "Referencia", "ID transacción", "ID operación", "ID de fila", "Sucursal", "Fecha de comprobante", "Fecha de carga",
  "Tipo comprob.", "Nro. comprobante", "Tipo comprob. asociado", "Nro. comprobante asociado", "Nro de nota de venta",
  "ID cliente", "Código del cliente", "Razón social", "Cond. IVA", "Tipo de documento identificatorio",
  "Número de documento identificatorio", "Vendedor", "Condición de venta", "Lista de precios", "Vencimiento", "CAE",
  "ID artículo", "Código", "Descripción", "Costo", "Cantidad", "Precio unitario", "Subtotal neto gravado", "Alicuota IVA",
  "Neto gravado comprobante", "IVA 10.5", "IVA 21", "Perc IIBB", "Total comprobante", "Usuario", "Observaciones",
];

/** Fila con las columnas nombradas; el resto vacio. */
function fila(valores: Record<string, string>): string[] {
  return ENC.map((h) => valores[h] ?? "");
}

const FACTURA = {
  Referencia: "Encabezado", "ID transacción": "39", "ID operación": "100", "ID de fila": "-", Sucursal: "OFICINA COMERCIAL",
  "Fecha de comprobante": "27/11/2026", "Fecha de carga": "27/11/2026 15:46:15", "Tipo comprob.": "FCA",
  "Nro. comprobante": "0003-00000717", "Tipo comprob. asociado": "", "Nro. comprobante asociado": "No hay comprobante asociado",
  "Nro de nota de venta": "0001-00000520", "ID cliente": "5001", "Código del cliente": "020", "Razón social": "Cliente Demo SA",
  "Cond. IVA": "IVA Responsable Inscripto", "Tipo de documento identificatorio": "DNI",
  "Número de documento identificatorio": "30-11111111-1", Vendedor: "Vendedora, Demo", "Condición de venta": "0-30",
  "Lista de precios": "Clientes", Vencimiento: "27/12/2026", CAE: "86484820277685",
  "Neto gravado comprobante": "1000.0", "IVA 10.5": "0.0", "IVA 21": "210.0", "Perc IIBB": "0.0", "Total comprobante": "1210.0",
};
const RENGLON = (idFila: string, subtotal: string, idOp = "100") => ({
  Referencia: "Detalle", "ID operación": idOp, "ID de fila": idFila, "Fecha de comprobante": "27/11/2026",
  "Tipo comprob.": "FCA", "Nro. comprobante": "0003-00000717", "ID artículo": "517778", Código: "020-Demo-01",
  Descripción: "Bs Tubo Cristal B/D de 20x30/40mic - Imp 1c/1c - Conf Fondo", Costo: "6.5", Cantidad: "100.0",
  "Precio unitario": "5.0", "Subtotal neto gravado": subtotal, "Alicuota IVA": "21.0",
});
const REMITO = {
  ...FACTURA, "ID operación": "101", "Tipo comprob.": "RE", "Nro. comprobante": "0003-00001463", CAE: "",
  "Nro de nota de venta": "", "IVA 21": "0.0", "Neto gravado comprobante": "500.0", "Total comprobante": "500.0",
  "Fecha de comprobante": "02/11/2026",
};
const NOTA_CREDITO = {
  ...REMITO, "ID operación": "102", "Tipo comprob.": "NC", "Nro. comprobante": "0003-00000040",
  "Tipo comprob. asociado": "RE", "Nro. comprobante asociado": "0003-00001463",
  "Neto gravado comprobante": "-500.0", "Total comprobante": "-500.0", "Fecha de comprobante": "29/11/2026",
};

const TITULOS = [["Detalle de ventas realizadas Desde: 01/11/2026 Hasta: 30/11/2026"], ["Tipo de exportación: encabezados - detalles - valores"]];

describe("helpers del export de ventas", () => {
  it("lee numeros con punto decimal y '-' como vacio", () => {
    expect(numeroExport("538106.36")).toBe(538106.36);
    expect(numeroExport("-586743.8")).toBe(-586743.8);
    expect(numeroExport("-")).toBeNull();
    expect(numeroExport("")).toBeNull();
  });

  it("convierte fechas con y sin hora", () => {
    expect(fechaExport("27/11/2026")).toBe("2026-11-27");
    expect(fechaExport("1/2/2026 9:05:06")).toBe("2026-02-01 09:05:06");
    expect(fechaExport("2026-11-27")).toBeNull();
  });

  it("separa punto de venta y numero", () => {
    expect(parsearNumeroComprobante("0003-00001463")).toEqual({ puntoVenta: 3, numero: 1463 });
    expect(parsearNumeroComprobante("1463")).toBeNull();
  });

  it("asigna remitos y notas internas a la cuenta B", () => {
    expect(cuentaDeTipo("RE")).toBe("B");
    expect(cuentaDeTipo("NC")).toBe("B");
    expect(cuentaDeTipo("FCA")).toBe("A");
    expect(cuentaDeTipo("NCB")).toBe("A");
  });
});

describe("interpretarVentasIpn", () => {
  it("arma comprobantes con sus renglones y el resumen", () => {
    const tabla = [
      ...TITULOS,
      ENC,
      fila(FACTURA),
      fila(RENGLON("9001", "600.0")),
      fila(RENGLON("9002", "400.0")),
      fila(REMITO),
      fila(RENGLON("9003", "500.0", "101")),
      fila(NOTA_CREDITO),
      fila({ ...RENGLON("9004", "-500.0", "102") }),
      fila({ Referencia: "Valores", "ID operación": "100" }),
    ];
    const { ventas, resumen } = interpretarVentasIpn(tabla);
    expect(ventas).toHaveLength(3);
    const [fa, re, nc] = ventas;
    expect(fa).toMatchObject({
      idOperacion: 100, tipo: "FCA", puntoVenta: 3, numero: 717, fecha: "2026-11-27", fechaCarga: "2026-11-27 15:46:15",
      numeroAsociado: null, notaVenta: "0001-00000520", clienteIdIpn: 5001, documento: "30111111111",
      neto: 1000, iva21: 210, total: 1210, cae: "86484820277685",
    });
    expect(fa.items.map((i) => i.idFila)).toEqual([9001, 9002]);
    expect(fa.items[0]).toMatchObject({ codigo: "020-Demo-01", costo: 6.5, cantidad: 100, subtotal: 600, alicuota: 21 });
    expect(re.cae).toBeNull();
    expect(nc).toMatchObject({ tipoAsociado: "RE", numeroAsociado: "0003-00001463", neto: -500 });
    expect(resumen).toMatchObject({
      comprobantes: 3, renglones: 4, porTipo: { FCA: 1, RE: 1, NC: 1 }, netoPorCuenta: { A: 1000, B: 0 },
      desde: "2026-11-02", hasta: "2026-11-29", descartadas: [], advertencias: [], ignoradas: { Valores: 1 },
    });
  });

  it("descarta lo invalido y avisa lo que no cierra", () => {
    const tabla = [
      ENC,
      fila({ ...FACTURA, "Total comprobante": "1300.0" }),
      fila(RENGLON("9001", "900.0")),
      fila(RENGLON("9001", "100.0")),
      fila({ ...FACTURA }),
      fila({ ...REMITO, "Nro. comprobante": "sin numero" }),
      fila(RENGLON("9005", "10.0", "999")),
    ];
    const { ventas, resumen } = interpretarVentasIpn(tabla);
    expect(ventas).toHaveLength(1);
    expect(resumen.descartadas.map((d) => d.motivo)).toEqual([
      "ID de fila repetido: 9001.",
      "ID de operación repetido: 100.",
      'Número de comprobante inválido: "sin numero".',
      "Renglón sin comprobante (ID de operación 999).",
    ]);
    expect(resumen.advertencias.map((a) => a.motivo)).toEqual([
      "FCA 3-717: neto + impuestos (1210.00) no da el total (1300.00).",
      "FCA 3-717: los renglones suman 900.00 y el neto es 1000.00.",
    ]);
  });

  it("rechaza un archivo que no es el detalle de ventas", () => {
    expect(() => interpretarVentasIpn([["Código", "Descripción"]])).toThrow(/Referencia/);
  });
});
