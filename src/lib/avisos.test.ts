import { describe, expect, it } from "vitest";
import { cuerpoAviso, enlaceAviso, leerDesde, porAnunciar, tituloAviso, type AvisoPedido } from "./avisos";

const pedido = (id: number, extra: Partial<AvisoPedido> = {}): AvisoPedido => ({
  id,
  origen: "cotizador",
  nombre: "Ana Pérez",
  empresa: null,
  resumen: "Bolsas tipo camiseta 40x50, estándar, 1 color 1 cara, 5.000 u.",
  subtotal: 794900,
  cliente: null,
  ...extra,
});

describe("leerDesde", () => {
  it("acepta un id entero y rechaza lo demas", () => {
    expect(leerDesde("12")).toBe(12);
    expect(leerDesde("0")).toBe(0);
    expect(leerDesde(null)).toBeNull();
    expect(leerDesde("")).toBeNull();
    expect(leerDesde("-3")).toBeNull();
    expect(leerDesde("1.5")).toBeNull();
    expect(leerDesde("12abc")).toBeNull();
    expect(leerDesde("99999999999")).toBeNull();
  });
});

describe("porAnunciar", () => {
  it("deja solo los posteriores al ultimo anunciado", () => {
    expect(porAnunciar([pedido(3), pedido(4), pedido(5)], 4).map((p) => p.id)).toEqual([5]);
    expect(porAnunciar([pedido(3)], 3)).toEqual([]);
  });
});

describe("texto del aviso", () => {
  it("dice el numero, quien lo pidio, que pidio y el subtotal", () => {
    expect(tituloAviso(pedido(7))).toBe("Nuevo pedido web #7");
    expect(tituloAviso(pedido(7, { origen: "asistente" }))).toBe("Nuevo pedido web #7 (Gepé)");
    const cuerpo = cuerpoAviso(pedido(7, { empresa: "Tienda Sol" }));
    expect(cuerpo).toContain("Tienda Sol (Ana Pérez): Bolsas tipo camiseta 40x50");
    expect(cuerpo).toMatch(/794\.900/);
    expect(cuerpoAviso(pedido(7))).toMatch(/^Ana Pérez: /);
    expect(cuerpoAviso(pedido(7, { cliente: "Ya es cliente: Tienda Sol" }))).toMatch(/ · Ya es cliente: Tienda Sol$/);
  });

  it("lleva a la bandeja, al pedido", () => {
    expect(enlaceAviso({ id: 7 })).toBe("/presupuestos/web#pedido-7");
  });
});
