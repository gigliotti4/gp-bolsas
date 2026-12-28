import { describe, expect, it } from "vitest";
import { coincidenciaPorCuit, cuitBuscable, textoCoincidencia, type ClienteDelCuit } from "./cliente-de-pedido";

const CUIT = "33-69345023-9";
const deAna: ClienteDelCuit = { id: 1, nombre: "Comercio Sol", vendedorId: 10, vendedor: "Ana" };
const deBeto: ClienteDelCuit = { id: 2, nombre: "Sol SRL", vendedorId: 20, vendedor: "Beto" };
const todos = () => true;
const con = (...c: ClienteDelCuit[]) => new Map([["33693450239", c]]);
const soloAna = (v: number | null) => v === 10;

describe("cuitBuscable", () => {
  it("deja los 11 digitos de un CUIT valido, con o sin guiones", () => {
    expect(cuitBuscable(CUIT)).toBe("33693450239");
    expect(cuitBuscable("33 69345023 9")).toBe("33693450239");
  });

  it("descarta lo que no es un CUIT", () => {
    expect(cuitBuscable(undefined)).toBeNull();
    expect(cuitBuscable("")).toBeNull();
    expect(cuitBuscable("33-69345023-8")).toBeNull(); // digito verificador mal
    expect(cuitBuscable("12345678")).toBeNull(); // un DNI
  });
});

describe("coincidenciaPorCuit", () => {
  it("sin CUIT no se puede saber", () => {
    expect(coincidenciaPorCuit(null, con(deAna), todos)).toEqual({ tipo: "sin-cuit" });
    expect(coincidenciaPorCuit("123", con(deAna), todos)).toEqual({ tipo: "sin-cuit" });
  });

  it("un CUIT que no tiene ningun cliente es un cliente nuevo", () => {
    expect(coincidenciaPorCuit(CUIT, new Map([["30000000000", [deAna]]]), todos)).toEqual({ tipo: "nuevo" });
    expect(coincidenciaPorCuit(CUIT, new Map(), todos)).toEqual({ tipo: "nuevo" });
    expect(coincidenciaPorCuit(CUIT, con(), todos)).toEqual({ tipo: "nuevo" });
  });

  it("devuelve los clientes que el usuario puede ver", () => {
    expect(coincidenciaPorCuit(CUIT, con(deAna, deBeto), todos)).toEqual({ tipo: "cliente", clientes: [deAna, deBeto] });
    expect(coincidenciaPorCuit(CUIT, con(deAna, deBeto), soloAna)).toEqual({ tipo: "cliente", clientes: [deAna] });
  });

  it("de un cliente ajeno dice solo de que vendedor es", () => {
    expect(coincidenciaPorCuit(CUIT, con(deBeto), soloAna)).toEqual({ tipo: "ajeno", vendedores: ["Beto"] });
    expect(coincidenciaPorCuit(CUIT, con({ ...deBeto, vendedorId: null, vendedor: null }), soloAna)).toEqual({
      tipo: "ajeno",
      vendedores: ["sin vendedor"],
    });
  });
});

describe("textoCoincidencia", () => {
  it("lo dice en una linea para el aviso", () => {
    expect(textoCoincidencia({ tipo: "cliente", clientes: [deAna, deBeto] })).toBe("Ya es cliente: Comercio Sol · Sol SRL");
    expect(textoCoincidencia({ tipo: "ajeno", vendedores: ["Beto", "Ana"] })).toBe("Ya es cliente de Beto y Ana");
    expect(textoCoincidencia({ tipo: "nuevo" })).toBe("Cliente nuevo");
    expect(textoCoincidencia({ tipo: "sin-cuit" })).toBeNull();
  });
});
