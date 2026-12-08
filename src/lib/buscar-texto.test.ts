import { describe, expect, it } from "vitest";
import { coincide, normalizarTexto, segmentos } from "./buscar-texto";

describe("normalizarTexto", () => {
  it("saca tildes y pasa a minusculas", () => {
    expect(normalizarTexto("García LÓPEZ Ñandú")).toBe("garcia lopez ñandu".replace("ñ", "n"));
  });
});

describe("coincide", () => {
  it("ignora tildes y mayusculas", () => {
    expect(coincide(["García S.A."], "garcia")).toBe(true);
  });
  it("acepta varias palabras en cualquier orden y en campos distintos", () => {
    expect(coincide(["López Hnos", null, "Rosario"], "rosario lopez")).toBe(true);
    expect(coincide(["López Hnos", "Rosario"], "lopez cordoba")).toBe(false);
  });
  it("consulta vacia coincide con todo", () => {
    expect(coincide(["x"], "   ")).toBe(true);
  });
  it("busca CUIT con o sin guiones si se pasan las dos formas", () => {
    const cuit = "30-12345678-9";
    expect(coincide([cuit, cuit.replace(/\D/g, "")], "3012345")).toBe(true);
    expect(coincide([cuit, cuit.replace(/\D/g, "")], "30-1234")).toBe(true);
  });
});

describe("segmentos", () => {
  it("marca la coincidencia conservando el texto original", () => {
    expect(segmentos("García López", "garcia")).toEqual([
      { texto: "García", marcado: true },
      { texto: " López", marcado: false },
    ]);
  });
  it("marca todas las palabras y todas las apariciones", () => {
    expect(segmentos("Bolsas Rosario - Rosario Norte", "rosa nor")).toEqual([
      { texto: "Bolsas ", marcado: false },
      { texto: "Rosa", marcado: true },
      { texto: "rio - ", marcado: false },
      { texto: "Rosa", marcado: true },
      { texto: "rio ", marcado: false },
      { texto: "Nor", marcado: true },
      { texto: "te", marcado: false },
    ]);
  });
  it("sin consulta devuelve un solo segmento", () => {
    expect(segmentos("Hola", "")).toEqual([{ texto: "Hola", marcado: false }]);
  });
});
