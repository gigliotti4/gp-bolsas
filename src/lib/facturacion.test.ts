import { describe, expect, it } from "vitest";
import {
  borradorFactura,
  calcularImportes,
  facturadoNeto,
  formatearNumeroComprobante,
  numeroDeTexto,
  parsearComprobante,
  parsearNumeroComprobante,
  parsearRemito,
  resumenFacturacion,
  resumenRemitos,
  saldoAFacturar,
  tipoFacturaPara, produccionTerminada } from "./facturacion";

describe("tipo de factura segun el cliente", () => {
  it("responsable inscripto recibe A, el resto B", () => {
    expect(tipoFacturaPara("Responsable Inscripto")).toBe("FA");
    expect(tipoFacturaPara("Monotributo")).toBe("FB");
    expect(tipoFacturaPara("Exento")).toBe("FB");
    expect(tipoFacturaPara("Consumidor Final")).toBe("FB");
  });

  it("sin condicion no se sabe", () => {
    expect(tipoFacturaPara(null)).toBeNull();
  });
});

describe("importes", () => {
  it("calcula IVA 21 % y total a centavos", () => {
    expect(calcularImportes(1000, 0.21)).toEqual({ neto: 1000, iva: 210, total: 1210 });
    expect(calcularImportes(123.456, 0.21)).toEqual({ neto: 123.46, iva: 25.93, total: 149.39 });
  });

  it("acepta 10,5 % y exento", () => {
    expect(calcularImportes(200, 0.105)).toEqual({ neto: 200, iva: 21, total: 221 });
    expect(calcularImportes(200, 0)).toEqual({ neto: 200, iva: 0, total: 200 });
  });
});

describe("numero de comprobante", () => {
  it("formatea con ceros", () => {
    expect(formatearNumeroComprobante(3, 1234)).toBe("0003-00001234");
  });

  it("parsea completo o abreviado", () => {
    expect(parsearNumeroComprobante("0003-00001234")).toEqual({ puntoVenta: 3, numero: 1234 });
    expect(parsearNumeroComprobante("3-1234")).toEqual({ puntoVenta: 3, numero: 1234 });
    expect(parsearNumeroComprobante("1234")).toBeNull();
    expect(parsearNumeroComprobante("0000-00000001")).toBeNull();
  });
});

describe("saldo a facturar", () => {
  const facturas = [
    { tipo: "FA" as const, neto: 600 },
    { tipo: "FA" as const, neto: 400 },
    { tipo: "NCA" as const, neto: 100 },
  ];

  it("las notas de credito restan", () => {
    expect(facturadoNeto(facturas)).toBe(900);
    expect(saldoAFacturar(1000, facturas)).toBe(100);
  });

  it("nunca es negativo", () => {
    expect(saldoAFacturar(500, facturas)).toBe(0);
  });
});

describe("resumenFacturacion", () => {
  it("distingue los cuatro estados", () => {
    expect(resumenFacturacion(0, []).estado).toBe("no_aplica");
    expect(resumenFacturacion(1000, []).estado).toBe("sin_facturar");
    expect(resumenFacturacion(1000, [{ tipo: "FB", neto: 500 }])).toMatchObject({ estado: "parcial", saldo: 500 });
    expect(resumenFacturacion(1000, [{ tipo: "FB", neto: 1000 }]).estado).toBe("facturado");
  });

  it("tolera diferencias de redondeo menores a $1", () => {
    expect(resumenFacturacion(1000, [{ tipo: "FA", neto: 999.5 }]).estado).toBe("facturado");
  });
});

describe("borradorFactura", () => {
  it("precarga factura A con el saldo y avisa lo que falta", () => {
    const b = borradorFactura({
      condicionIva: "Responsable Inscripto",
      cuit: "30712345671",
      conFactura: true,
      total: 1000,
      comprobantes: [{ tipo: "FA", neto: 400 }],
    });
    expect(b).toMatchObject({ tipo: "FA", neto: 600, iva: 126, total: 726, avisos: [] });
  });

  it("avisa sin condicion de IVA, sin CUIT y cotizado sin factura", () => {
    const b = borradorFactura({ condicionIva: null, cuit: null, conFactura: false, total: 1000, comprobantes: [] });
    expect(b.tipo).toBeNull();
    expect(b.avisos).toHaveLength(3);
  });
});

describe("parsearComprobante", () => {
  const base = { tipo: "FA", puntoVenta: "3", numero: "1234", fecha: "2026-12-08", neto: "1.000,50", alicuota: "0.21", cae: "", caeVence: "", detalle: "Anticipo" };

  it("acepta numeros con coma y separa el numero completo pegado", () => {
    const r = parsearComprobante(base);
    expect(r.ok && r.datos.neto).toBe(1000.5);
    const pegado = parsearComprobante({ ...base, puntoVenta: "", numero: "0005-00000077" });
    expect(pegado.ok && pegado.datos).toMatchObject({ puntoVenta: 5, numero: 77 });
  });

  it("rechaza un CAE que no tenga 14 digitos", () => {
    const r = parsearComprobante({ ...base, cae: "1234567890123" });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.error).toMatch(/14 dígitos/);
  });

  it("pide el neto si falta", () => {
    const r = parsearComprobante({ ...base, neto: "" });
    expect(!r.ok && r.error).toMatch(/neto/);
  });
});

describe("remitos", () => {
  it("exige al menos una cantidad", () => {
    const r = parsearRemito({ numero: "0001-00000010", fecha: "2026-12-08", cantidad: "", kg: "", bultos: "" });
    expect(!r.ok && r.error).toMatch(/al menos/);
    const ok = parsearRemito({ numero: "0001-00000010", fecha: "2026-12-08", kg: "86,5", bultos: "4" });
    expect(ok.ok && ok.datos).toMatchObject({ kg: 86.5, bultos: 4, cantidad: null });
  });

  it("resume lo entregado", () => {
    expect(resumenRemitos([])).toBe("—");
    expect(
      resumenRemitos([
        { cantidad: 5000, kg: 40, bultos: 2 },
        { cantidad: 4800, kg: 46.5, bultos: null },
      ]),
    ).toBe("2 remitos · 9.800 u · 86,5 kg · 2 bultos");
  });
});

describe("numeroDeTexto (numeros a la argentina, tambien en el cotizador)", () => {
  it("el punto es de miles y la coma decimal", () => {
    expect(numeroDeTexto("3.333")).toBe(3333);
    expect(numeroDeTexto("10.000")).toBe(10000);
    expect(numeroDeTexto("1.500,5")).toBe(1500.5);
    expect(numeroDeTexto("12,5")).toBe(12.5);
    expect(numeroDeTexto("40")).toBe(40);
  });
  it("vacio es null y lo ilegible NaN", () => {
    expect(numeroDeTexto("")).toBeNull();
    expect(numeroDeTexto("  ")).toBeNull();
    expect(numeroDeTexto("tres")).toBeNaN();
  });
});

describe("produccionTerminada", () => {
  it("todas las OT vigentes terminadas, sin contar las canceladas", () => {
    expect(produccionTerminada(["terminada", "terminada"])).toBe(true);
    expect(produccionTerminada(["terminada", "cancelada"])).toBe(true);
    expect(produccionTerminada(["terminada", "en_produccion"])).toBe(false);
    expect(produccionTerminada(["pendiente"])).toBe(false);
  });

  it("sin OT (o solo canceladas) no hay produccion terminada", () => {
    expect(produccionTerminada([])).toBe(false);
    expect(produccionTerminada(["cancelada"])).toBe(false);
  });
});
