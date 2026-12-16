import { describe, expect, it } from "vitest";
import {
  REGLAS_CERO,
  calcularComision,
  completarReglas,
  esPrimeraCompra,
  fraccionAPorcentaje,
  porcentajeAFraccion,
} from "./comisiones";

const reglas = { ...REGLAS_CERO, instagram: { primera: 0.015, siguientes: 0.01 } };

describe("porcentajeAFraccion", () => {
  it("acepta coma, vacio y rechaza fuera de rango", () => {
    expect(porcentajeAFraccion("1,5")).toBe(0.015);
    expect(porcentajeAFraccion("")).toBe(0);
    expect(porcentajeAFraccion("101")).toBeNull();
    expect(porcentajeAFraccion("abc")).toBeNull();
    expect(fraccionAPorcentaje(0.015)).toBe("1,5");
  });
});

describe("esPrimeraCompra", () => {
  it("es primera solo sin aceptados previos ni ventas del sistema anterior", () => {
    expect(esPrimeraCompra({ aceptadosAnteriores: 0, fechaUltimaVenta: null })).toBe(true);
    expect(esPrimeraCompra({ aceptadosAnteriores: 1, fechaUltimaVenta: null })).toBe(false);
    expect(esPrimeraCompra({ aceptadosAnteriores: 0, fechaUltimaVenta: "2025-03-01" })).toBe(false);
  });
});

describe("calcularComision", () => {
  it("usa la regla del canal segun sea primera compra o no", () => {
    const primera = calcularComision({ canal: "instagram", primeraCompra: true, reglas, base: 100_000 });
    expect(primera?.porcentaje).toBe(0.015);
    expect(primera?.monto).toBe(1500);
    expect(primera?.detalle).toBe("Instagram, primera compra");
    const siguiente = calcularComision({ canal: "instagram", primeraCompra: false, reglas, base: 100_000 });
    expect(siguiente?.monto).toBe(1000);
    expect(siguiente?.detalle).toBe("Instagram, compra siguiente");
  });
  it("la base es lo facturado: sin facturas es 0 y un saldo negativo (mas notas de credito) no resta", () => {
    expect(calcularComision({ canal: "instagram", primeraCompra: false, reglas, base: 0 })?.monto).toBe(0);
    const nc = calcularComision({ canal: "instagram", primeraCompra: false, reglas, base: -5000 });
    expect(nc?.monto).toBe(0);
    expect(nc?.base).toBe(-5000);
  });
  it("sin canal o canal desconocido no hay comision", () => {
    expect(calcularComision({ canal: null, primeraCompra: true, reglas, base: 100 })).toBeNull();
    expect(calcularComision({ canal: "tiktok", primeraCompra: true, reglas, base: 100 })).toBeNull();
  });
});

describe("completarReglas", () => {
  it("rellena con 0 los canales sin fila e ignora canales desconocidos", () => {
    const r = completarReglas([
      { canal: "web", primera: 0.02, siguientes: 0.01 },
      { canal: "otro", primera: 1, siguientes: 1 },
    ]);
    expect(r.web).toEqual({ primera: 0.02, siguientes: 0.01 });
    expect(r.propio).toEqual({ primera: 0, siguientes: 0 });
    expect(Object.keys(r)).toHaveLength(4);
  });
});
