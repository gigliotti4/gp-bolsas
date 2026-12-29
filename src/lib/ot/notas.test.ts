import { describe, expect, it } from "vitest";
import { accedeANotas, limpiarNota, MAX_TEXTO_NOTA, puedeBorrarNota } from "./notas";

const oficina = { id: 1, permisos: ["ordenes.ver"] as const, sector: null };
const impresor = { id: 2, permisos: ["produccion.tablet"] as const, sector: "impresion" as const };
const supervisor = { id: 3, permisos: ["ordenes.editar", "produccion.tablet"] as const, sector: null };

describe("notas de la OT", () => {
  it("las ve y escribe quien puede abrir la OT", () => {
    expect(accedeANotas(oficina, [])).toBe(true);
    expect(accedeANotas(supervisor, ["extrusion"])).toBe(true);
    expect(accedeANotas(impresor, ["extrusion", "impresion"])).toBe(true);
  });

  it("no entra el operario de un sector que no trabaja la OT ni quien no ve ordenes", () => {
    expect(accedeANotas(impresor, ["extrusion", "confeccion"])).toBe(false);
    expect(accedeANotas({ ...impresor, sector: null }, ["impresion"])).toBe(false);
    expect(accedeANotas({ id: 4, permisos: ["presupuestos.ver"], sector: null }, ["extrusion"])).toBe(false);
  });

  it("la borra su autor o quien edita las OT", () => {
    expect(puedeBorrarNota(impresor, 2)).toBe(true);
    expect(puedeBorrarNota(impresor, 1)).toBe(false);
    expect(puedeBorrarNota(oficina, 2)).toBe(false);
    expect(puedeBorrarNota(supervisor, 2)).toBe(true);
  });

  it("limpia el texto y rechaza lo vacio o demasiado largo", () => {
    expect(limpiarNota("  hola\r\nche\u0000 ")).toBe("hola\nche");
    expect(limpiarNota(" \n ")).toBeNull();
    expect(limpiarNota(null)).toBeNull();
    expect(limpiarNota("a".repeat(MAX_TEXTO_NOTA))).toHaveLength(MAX_TEXTO_NOTA);
    expect(limpiarNota("a".repeat(MAX_TEXTO_NOTA + 1))).toBeNull();
  });
});
