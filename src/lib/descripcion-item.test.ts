import { describe, expect, it } from "vitest";
import {
  armarDescripcion,
  confeccionCotizador,
  leerDescripcion,
  medidaItem,
  otrosAdicionales,
  rinonDe,
  tipoDe,
} from "./descripcion-item";
import type { ItemEntrada } from "./pricing/types";

const base: ItemEntrada = {
  categoria: "bolsa",
  tipo: "Tubo",
  unidadVenta: "Unid",
  ancho: 25,
  largo: 50,
  micrones: 60,
  material: "B/D",
  masterPct: 0.03,
  colorMaster: "Cristal",
  colores: 2,
  caras: 1,
  confeccion: "Bs Tubo",
  adicional: "Fondo",
  extra: 0,
  margen: 0.15,
};

const bobina: ItemEntrada = {
  ...base,
  categoria: "bobina",
  tipo: "Lamina",
  unidadVenta: "Kg",
  ancho: 30,
  largo: 0,
  micrones: 25,
  colorMaster: "Natural",
  material: "A/D",
  colores: 0,
  confeccion: "Bobina",
  adicional: "",
};

describe("armarDescripcion", () => {
  it("bolsa: Bs, tipo, color, material, medida, impresion y confeccion", () => {
    expect(armarDescripcion(base)).toBe("Bs Tubo Cristal B/D de 25x50/60mic - Imp 2c/1c - Conf Fondo");
  });

  it("confeccion con riñón", () => {
    expect(armarDescripcion({ ...base, rinon: true })).toBe("Bs Tubo Cristal B/D de 25x50/60mic - Imp 2c/1c - Conf Fondo + Riñón");
    expect(armarDescripcion({ ...base, adicional: "", rinon: true })).toContain("- Conf Riñón");
  });

  it("fuelle con su medida, blanco, 6 colores 2 caras, troquel", () => {
    const e: ItemEntrada = { ...base, tipo: "Fuelle", fuelle: 8, colorMaster: "Bco", colores: 6, caras: 2, adicional: "Troquelado" };
    expect(armarDescripcion(e)).toBe("Bs F8 Blanco B/D de 25x50/60mic - Imp 6c/2c - Conf Troquel");
  });

  it("bobina sin largo ni metros, sin impresion ni confeccion", () => {
    expect(armarDescripcion(bobina)).toBe("Bob Lámina Natural A/D de 30/25mic - Sin Imp - Sin Conf");
  });

  it("bobina con metros los escribe como iPN, con coma decimal", () => {
    expect(armarDescripcion({ ...bobina, ancho: 30.5, metrosBobina: 500 })).toBe(
      "Bob Lámina Natural A/D de 30,5x500Mts/25mic - Sin Imp - Sin Conf",
    );
  });

  it("agrega la aclaracion al final", () => {
    expect(armarDescripcion({ ...base, aclaracion: " (OCTOGONOS) NARANJA " })).toBe(
      "Bs Tubo Cristal B/D de 25x50/60mic - Imp 2c/1c - Conf Fondo - (OCTOGONOS) NARANJA",
    );
  });

  it("item viejo sin categoria ni tipo: los deduce de la confeccion", () => {
    const viejo: ItemEntrada = { ...base, categoria: undefined, tipo: undefined, confeccion: "Bs Riñon", adicional: "" };
    expect(armarDescripcion(viejo)).toBe("Bs Cristal B/D de 25x50/60mic - Imp 2c/1c - Conf Riñón");
    const bobVieja: ItemEntrada = { ...bobina, categoria: undefined, tipo: undefined, adicional: "Lamina" };
    expect(armarDescripcion(bobVieja)).toBe("Bob Lámina Natural A/D de 30/25mic - Sin Imp - Sin Conf");
  });
});

describe("medidaItem", () => {
  it("ancho x largo / mic, o ancho x metros en una bobina", () => {
    expect(medidaItem({ ancho: 40, largo: 50, micrones: 60 })).toBe("40x50/60mic");
    expect(medidaItem({ ancho: 15, largo: 0, micrones: 60, metrosBobina: 500 })).toBe("15x500Mts/60mic");
    expect(medidaItem({ ancho: 5, largo: 0, micrones: 50 })).toBe("5/50mic");
  });
});

describe("confeccionCotizador", () => {
  const disponibles = ["Bs Tubo", "Bs Riñon", "Bs C/Fuelle", "Ab 1/Lado", "Bobina"];

  it("sale del tipo; el riñón usa su tarifa; la bobina, la suya", () => {
    expect(confeccionCotizador("bolsa", "Tubo", false, disponibles)).toBe("Bs Tubo");
    expect(confeccionCotizador("bolsa", "Fuelle", false, disponibles)).toBe("Bs C/Fuelle");
    expect(confeccionCotizador("bolsa", "Ab 1 Lado", false, disponibles)).toBe("Ab 1/Lado");
    expect(confeccionCotizador("bolsa", "Tubo", true, disponibles)).toBe("Bs Riñon");
    expect(confeccionCotizador("bolsa", "Lamina", false, disponibles)).toBe("");
    expect(confeccionCotizador("bobina", "Tubo", false, disponibles)).toBe("Bobina");
  });

  it("si la tarifa no esta cargada no la elige", () => {
    expect(confeccionCotizador("bolsa", "Tubo", false, ["Bobina"])).toBe("");
  });
});

describe("datos de items viejos", () => {
  it("tipoDe y rinonDe", () => {
    expect(tipoDe({ confeccion: "Bs C/Fuelle", adicional: "" })).toBe("Fuelle");
    expect(tipoDe({ confeccion: "Bobina", adicional: "Lamina" })).toBe("Lamina");
    expect(tipoDe({ tipo: "Tubo", confeccion: "Ab 1/Lado", adicional: "" })).toBe("Tubo");
    expect(rinonDe({ confeccion: "Bs Riñon" })).toBe(true);
    expect(rinonDe({ rinon: false, confeccion: "Bs Riñon" })).toBe(false);
  });

  it("otrosAdicionales deja afuera la lista del cliente y los tipos", () => {
    expect(otrosAdicionales(["Tubo", "Fondo", "Lamina", "Lateral", "UltraSonido", "Troquelado", "Perforacion"])).toEqual([
      "UltraSonido",
      "Perforacion",
    ]);
  });
});

describe("leerDescripcion", () => {
  it("bobina tubo de iPN", () => {
    expect(leerDescripcion("Bobina tubo B/D Cristal de 5/50mic- sin impresión")).toEqual({
      categoria: "bobina",
      tipo: "Tubo",
      ancho: 5,
      micrones: 50,
      material: "B/D",
      colorMaster: "Cristal",
      colores: 0,
    });
  });

  it("bobina con metros: van a metros por bobina, no al largo", () => {
    const d = leerDescripcion("Bob Tubo Cristal de 15x500Mts/60Mic - Imp 3C/1C - En BOBINA");
    expect(d).toMatchObject({ categoria: "bobina", tipo: "Tubo", ancho: 15, metrosBobina: 500, micrones: 60, colores: 3, caras: 1 });
    expect(d.largo).toBeUndefined();
  });

  it("bobina troquelada con fuelle y largo", () => {
    expect(leerDescripcion("BOBINA (F4) Cristal B/D de 20x30/30mic - Sin Imp - TROQUELADA")).toMatchObject({
      categoria: "bobina",
      tipo: "Fuelle",
      fuelle: 4,
      ancho: 20,
      largo: 30,
      micrones: 30,
      adicional: "Troquelado",
    });
  });

  it("bolsa abierta 1 lado con confeccion lateral", () => {
    expect(leerDescripcion("Bs Ab 1/Lado P/P Cristal de 25x35/25mic - Sin Imp - Conf Lateral")).toEqual({
      categoria: "bolsa",
      tipo: "Ab 1 Lado",
      ancho: 25,
      largo: 35,
      micrones: 25,
      material: "P/P",
      colorMaster: "Cristal",
      colores: 0,
      adicional: "Lateral",
    });
  });

  it("bolsa de Asana con fuelle, impresion, fondo y riñón", () => {
    expect(leerDescripcion("Bs (F8) A/D natural de 40X50/60mic - Imp 1c/1c - Conf Fondo + riñon")).toMatchObject({
      categoria: "bolsa",
      tipo: "Fuelle",
      fuelle: 8,
      ancho: 40,
      largo: 50,
      micrones: 60,
      material: "A/D",
      colorMaster: "Natural",
      colores: 1,
      caras: 1,
      adicional: "Fondo",
      rinon: true,
    });
  });

  it("lee lo que arma armarDescripcion", () => {
    const texto = armarDescripcion({ ...base, colores: 6, caras: 2, rinon: true });
    expect(leerDescripcion(texto)).toMatchObject({
      categoria: "bolsa",
      tipo: "Tubo",
      ancho: 25,
      largo: 50,
      micrones: 60,
      material: "B/D",
      colorMaster: "Cristal",
      colores: 6,
      caras: 2,
      adicional: "Fondo",
      rinon: true,
    });
  });

  it("variantes de escritura: Ab/1L, Bco, rec tuti, 12,5", () => {
    expect(leerDescripcion("Bs Ab/1L -Bco A/D de 12,5x15/40mic - Imp 1C/2C - Conf Lateral")).toMatchObject({
      tipo: "Ab 1 Lado",
      colorMaster: "Bco",
      ancho: 12.5,
      colores: 1,
      caras: 2,
    });
    expect(leerDescripcion("Bs ab/1lado negro rec tuti de 60x35/50mic - SIN imp")).toMatchObject({
      material: "Rec Tuti",
      colorMaster: "Negro",
      colores: 0,
    });
  });

  it("lo que no reconoce queda sin definir", () => {
    expect(leerDescripcion("Toner NEGRO - Brother")).toEqual({ categoria: "bolsa", colorMaster: "Negro" });
  });
});
