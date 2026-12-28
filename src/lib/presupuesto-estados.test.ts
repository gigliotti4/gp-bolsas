import { describe, expect, it } from "vitest";
import { describirEvento, generaOt, puedeTransicionar, transicionesPermitidas } from "./presupuesto-estados";

const sinVinculos = { tieneOrdenes: false, tieneNotaVenta: false, tieneComprobantes: false };
const vendedor = { esAdmin: false, ...sinVinculos };
const admin = { esAdmin: true, ...sinVinculos };

describe("transiciones del presupuesto", () => {
  it("borrador solo puede pasar a enviado", () => {
    expect(transicionesPermitidas("borrador", vendedor)).toEqual(["enviado"]);
  });

  it("enviado puede ir a aceptado, rechazado o volver a borrador", () => {
    expect(transicionesPermitidas("enviado", vendedor)).toEqual(["aceptado", "rechazado", "borrador"]);
  });

  it("aceptado es terminal para el vendedor", () => {
    expect(transicionesPermitidas("aceptado", vendedor)).toEqual([]);
  });

  it("el admin puede deshacer la aceptacion solo si no hay OT", () => {
    expect(transicionesPermitidas("aceptado", admin)).toEqual(["enviado"]);
    expect(transicionesPermitidas("aceptado", { ...admin, tieneOrdenes: true })).toEqual([]);
  });

  it("con nota de venta o factura no se deshace la aceptacion", () => {
    expect(transicionesPermitidas("aceptado", { ...admin, tieneNotaVenta: true })).toEqual([]);
    expect(transicionesPermitidas("aceptado", { ...admin, tieneComprobantes: true })).toEqual([]);
  });

  it("enviado no vuelve a borrador si ya tiene OT, nota de venta o factura", () => {
    expect(transicionesPermitidas("enviado", { ...vendedor, tieneOrdenes: true })).toEqual(["aceptado", "rechazado"]);
    expect(transicionesPermitidas("enviado", { ...admin, tieneNotaVenta: true })).toEqual(["aceptado", "rechazado"]);
  });

  it("rechazado puede reenviarse", () => {
    expect(puedeTransicionar("rechazado", "enviado", vendedor)).toBe(true);
    expect(puedeTransicionar("rechazado", "aceptado", vendedor)).toBe(false);
  });

  it("pasar al mismo estado no es una transicion", () => {
    expect(puedeTransicionar("enviado", "enviado", admin)).toBe(false);
  });
});

describe("generar la OT desde el presupuesto", () => {
  it("se puede desde borrador, enviado o aceptado (lo acepta), no desde rechazado", () => {
    expect(generaOt("borrador")).toBe(true);
    expect(generaOt("enviado")).toBe(true);
    expect(generaOt("aceptado")).toBe(true);
    expect(generaOt("rechazado")).toBe(false);
  });
});

describe("describirEvento", () => {
  it("arma el texto del cambio de estado", () => {
    expect(describirEvento({ tipo: "estado", de: "borrador", a: "enviado", nota: null })).toBe("Borrador → Enviado");
  });

  it("devuelve la nota tal cual", () => {
    expect(describirEvento({ tipo: "nota", de: null, a: null, nota: "Llamé, pidió descuento" })).toBe("Llamé, pidió descuento");
  });
});
