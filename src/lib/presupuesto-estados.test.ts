import { describe, expect, it } from "vitest";
import { describirEvento, puedeTransicionar, transicionesPermitidas } from "./presupuesto-estados";

const vendedor = { esAdmin: false, tieneOrdenes: false };
const admin = { esAdmin: true, tieneOrdenes: false };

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

  it("rechazado puede reenviarse", () => {
    expect(puedeTransicionar("rechazado", "enviado", vendedor)).toBe(true);
    expect(puedeTransicionar("rechazado", "aceptado", vendedor)).toBe(false);
  });

  it("pasar al mismo estado no es una transicion", () => {
    expect(puedeTransicionar("enviado", "enviado", admin)).toBe(false);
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
