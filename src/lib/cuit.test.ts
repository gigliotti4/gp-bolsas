import { describe, expect, it } from "vitest";
import { formatearCuit, normalizarCuit, validarCuit } from "./cuit";

describe("CUIT", () => {
  it("acepta un CUIT valido con o sin guiones", () => {
    expect(validarCuit("33-69345023-9")).toBe(true); // ARCA
    expect(validarCuit("33693450239")).toBe(true);
  });

  it("rechaza digito verificador incorrecto", () => {
    expect(validarCuit("33-69345023-8")).toBe(false);
  });

  it("rechaza largos incorrectos y texto", () => {
    expect(validarCuit("")).toBe(false);
    expect(validarCuit("3369345023")).toBe(false);
    expect(validarCuit("336934502399")).toBe(false);
    expect(validarCuit("abcdefghijk")).toBe(false);
  });

  it("normaliza y formatea", () => {
    expect(normalizarCuit(" 33-69345023-9 ")).toBe("33693450239");
    expect(formatearCuit("33693450239")).toBe("33-69345023-9");
    expect(formatearCuit("123")).toBe("123");
  });
});
