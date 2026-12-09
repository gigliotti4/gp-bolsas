import { describe, expect, it } from "vitest";
import { contrasenaProvisoria, emailDisponible, localDesdeNombre } from "./usuarios-vendedores";

describe("localDesdeNombre", () => {
  it("da vuelta 'Apellido, Nombre' y saca tildes y espacios", () => {
    expect(localDesdeNombre("Meert, Natacha")).toBe("natacha.meert");
    expect(localDesdeNombre("Gelpi,  Delfina ")).toBe("delfina.gelpi");
    expect(localDesdeNombre("Núñez, José María")).toBe("jose.maria.nunez");
  });
  it("sin coma respeta el orden", () => {
    expect(localDesdeNombre("Ana Laura Flores")).toBe("ana.laura.flores");
    expect(localDesdeNombre("  ")).toBe("vendedor");
  });
});

describe("emailDisponible", () => {
  it("agrega un numero si el email ya existe", () => {
    const ocupados = new Set(["naty.godoy@gpbolsas.local", "naty.godoy2@gpbolsas.local"]);
    expect(emailDisponible("Godoy, Naty", "gpbolsas.local", ocupados)).toBe("naty.godoy3@gpbolsas.local");
    expect(emailDisponible("Ugarteche, Mauro", "gpbolsas.local", ocupados)).toBe("mauro.ugarteche@gpbolsas.local");
  });
});

describe("contrasenaProvisoria", () => {
  it("tiene el largo pedido y evita caracteres confusos", () => {
    const p = contrasenaProvisoria();
    expect(p).toHaveLength(12);
    expect(p).not.toMatch(/[0O1lI]/);
  });
});
