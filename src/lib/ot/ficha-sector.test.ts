import { describe, expect, it } from "vitest";
import { calcularOt } from "./calculo";
import { datoClaveSector, fichaSector } from "./ficha-sector";
import { datosVacios } from "./input";

describe("fichaSector", () => {
  const d = datosVacios();
  d.extrusion.medida = 40;
  d.extrusion.micronaje = 50;
  d.extrusion.metros = 2000;
  d.impresion.colores = 2;
  d.impresion.cilindro = 50;
  const c = calcularOt(d);

  it("cada sector devuelve filas con valor", () => {
    for (const s of ["extrusion", "impresion", "confeccion"] as const) {
      const filas = fichaSector(d, c, s);
      expect(filas.length).toBeGreaterThan(5);
      for (const [k, v] of filas) {
        expect(k).not.toBe("");
        expect(v).not.toBe("");
      }
    }
  });

  it("impresion incluye el cilindro y confeccion la medida de la bolsa", () => {
    expect(fichaSector(d, c, "impresion").find(([k]) => k === "Cilindro")?.[1]).toBe("50 cm");
    expect(fichaSector(d, c, "confeccion").find(([k]) => k === "Bolsa")?.[1]).toBe("40 x 50");
  });

  it("el dato clave de extrusion son los kg", () => {
    expect(datoClaveSector(d, c, "extrusion")).toMatch(/kg$/);
    expect(datoClaveSector(d, c, "impresion")).toContain("2 col.");
  });
});
