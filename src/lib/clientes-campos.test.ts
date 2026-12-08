import { describe, expect, it } from "vitest";
import { CAMPOS, parsearCliente, parsearFecha, parsearNumero, valorFormulario } from "./clientes-campos";
import type { Cliente } from "@/db/schema";

describe("parsearNumero", () => {
  it("entiende formato argentino y simple", () => {
    expect(parsearNumero("15.000,50")).toBe(15000.5);
    expect(parsearNumero("15000.5")).toBe(15000.5);
    expect(parsearNumero("15.000")).toBe(15000);
    expect(parsearNumero("-1.007.505,04")).toBe(-1007505.04);
    expect(parsearNumero("$ 300")).toBe(300);
    expect(parsearNumero("")).toBeNull();
    expect(parsearNumero("abc")).toBeNaN();
  });
});

describe("parsearFecha", () => {
  it("acepta dd/mm/aaaa y aaaa-mm-dd", () => {
    expect(parsearFecha("07/12/2026")).toBe("2026-12-07");
    expect(parsearFecha("1/2/2025")).toBe("2025-02-01");
    expect(parsearFecha("2026-12-07")).toBe("2026-12-07");
    expect(parsearFecha("")).toBeNull();
  });
  it("rechaza fechas imposibles", () => {
    expect(parsearFecha("31/02/2026")).toBe("invalida");
    expect(parsearFecha("ayer")).toBe("invalida");
  });
});

describe("parsearCliente", () => {
  const base = { razonSocial: "ACME SA" };

  it("arma la fila con tipos correctos", () => {
    const r = parsearCliente(
      {
        ...base,
        cuit: "30-70807703-4",
        descuento: "5",
        creditoMaximo: "15.000",
        fechaUltimaVenta: "2026-12-02",
        excluidoRg5329: "on",
        vendedorId: "3",
        email: "",
      },
      new Set([3]),
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.fila.cuit).toBe("30708077034");
    expect(r.fila.descuento).toBeCloseTo(0.05, 10);
    expect(r.fila.creditoMaximo).toBe(15000);
    expect(r.fila.fechaUltimaVenta).toBe("2026-12-02");
    expect(r.fila.excluidoRg5329).toBe(true);
    expect(r.fila.vendedorId).toBe(3);
    expect(r.fila.email).toBeNull();
  });

  it("informa errores por campo", () => {
    const r = parsearCliente(
      { razonSocial: "", cuit: "20222", email: "x@", saldo: "mucho", vendedorId: "99" },
      new Set([3]),
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errores).sort()).toEqual(["cuit", "email", "razonSocial", "saldo", "vendedorId"]);
  });

  it("muestra el porcentaje en el formulario", () => {
    const campo = CAMPOS.find((c) => c.k === "descuento")!;
    expect(valorFormulario(campo, { descuento: 0.075 } as Cliente)).toBe("7.5");
  });
});
