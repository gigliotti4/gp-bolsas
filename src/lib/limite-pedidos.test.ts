import { describe, expect, it } from "vitest";
import { LimitePorClave, origenesPermitidos } from "./limite-pedidos";

describe("limite de pedidos", () => {
  it("deja pasar hasta el maximo por ventana y despues corta", () => {
    const l = new LimitePorClave(2, 1000);
    expect([l.permitir("a", 0), l.permitir("a", 10), l.permitir("a", 20)]).toEqual([true, true, false]);
    expect(l.permitir("b", 20)).toBe(true);
    expect(l.permitir("a", 1000)).toBe(true);
  });

  it("lee los origenes permitidos sin barras finales ni espacios", () => {
    expect(origenesPermitidos(" https://www.gpbolsas.com.ar/ , http://localhost:8006 ,")).toEqual(
      new Set(["https://www.gpbolsas.com.ar", "http://localhost:8006"]),
    );
    expect(origenesPermitidos(undefined).size).toBe(0);
  });
});
