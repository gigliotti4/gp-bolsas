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
    expect(fichaSector(d, c, "confeccion").find(([k]) => k === "Medida final")?.[1]).toBe("40 x 50");
  });

  it("el dato clave de extrusion son los kg", () => {
    expect(datoClaveSector(d, c, "extrusion")).toMatch(/kg$/);
    expect(datoClaveSector(d, c, "impresion")).toContain("2 col.");
  });
});

describe("fichaSector con los datos del Excel nuevo", () => {
  it("agrega prioridad, codigos y la nota del sector solo si estan cargados", () => {
    const d = datosVacios();
    Object.assign(d.extrusion, { medida: 30, micronaje: 25, metros: 3000 });
    const sin = fichaSector(d, calcularOt(d), "extrusion");
    expect(sin.some(([k]) => k === "Nota" || k === "Prioridad" || k === "Código del material")).toBe(false);

    d.prioridad = "Urgente";
    Object.assign(d.extrusion, { codigoMaterial: "220", masterColor: "Blanco", codigoMaster: "M1", nota: "Ojo con el espesor" });
    const con = fichaSector(d, calcularOt(d), "extrusion");
    expect(con[0]).toEqual(["Prioridad", "URGENTE"]);
    expect(con).toContainEqual(["Código del material", "220"]);
    expect(con).toContainEqual(["Master color", "Blanco · cód. M1"]);
    expect(con.at(-1)).toEqual(["Nota", "Ojo con el espesor"]);
  });
});
