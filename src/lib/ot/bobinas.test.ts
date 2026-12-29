import { describe, expect, it } from "vitest";
import {
  ajusteTramoCerrado,
  bobinasDelSector,
  bobinasParaMarcar,
  bobinasPrevistas,
  cargaPorBobinas,
  leerBobina,
  producidoPorBobinas,
  resumenBobinas,
  siguienteNumeroBobina,
  textoAvanceBobinas,
  tramosConBobinas,
  usaBobinas,
  type BobinaMinima,
  diferenciaBobina,
  kgTeoricoBobina,
} from "./bobinas";

const b = (numero: number, extra: Partial<BobinaMinima> = {}): BobinaMinima => ({
  id: numero,
  numero,
  metros: 500,
  kg: 85,
  extrusionTramoId: 1,
  impresaEn: null,
  impresionTramoId: null,
  consumidaEn: null,
  confeccionTramoId: null,
  ...extra,
});

describe("bobinas previstas", () => {
  it("3.000 m en bobinas de 500 m son 6", () => {
    expect(bobinasPrevistas({ extrusion: { metros: 3000, mtsPorBobina: 500 } })).toBe(6);
    expect(usaBobinas({ extrusion: { mtsPorBobina: 500 } })).toBe(true);
  });
  it("redondea para arriba y sin metros por bobina no hay", () => {
    expect(bobinasPrevistas({ extrusion: { metros: 3100, mtsPorBobina: 500 } })).toBe(7);
    expect(bobinasPrevistas({ extrusion: { metros: 3000, mtsPorBobina: null } })).toBe(0);
    expect(usaBobinas({ extrusion: { mtsPorBobina: null } })).toBe(false);
  });
});

describe("leerBobina", () => {
  it("pide metros y peso mayores a 0", () => {
    expect(leerBobina({ metros: 500, kg: 85.5 })).toEqual({ ok: true, metros: 500, kg: 85.5 });
    expect(leerBobina({ metros: 500, kg: null }).ok).toBe(false);
    expect(leerBobina({ metros: 0, kg: 10 }).ok).toBe(false);
  });
});

describe("numeracion, resumen y avance", () => {
  it("numera a continuacion de la mayor", () => {
    expect(siguienteNumeroBobina([])).toBe(1);
    expect(siguienteNumeroBobina([{ numero: 1 }, { numero: 3 }])).toBe(4);
  });
  it("cuenta lo de cada sector", () => {
    const r = resumenBobinas([b(1, { impresaEn: new Date(), consumidaEn: new Date() }), b(2, { impresaEn: new Date() }), b(3, { kg: 84.5 })]);
    expect(r).toEqual({ extruidas: 3, impresas: 2, consumidas: 1, kg: 254.5, metros: 1500 });
    expect(bobinasDelSector(r, "impresion")).toBe(2);
    expect(textoAvanceBobinas(3, 6)).toBe("3 de 6 bobinas");
    expect(textoAvanceBobinas(1, 0)).toBe("1 bobina");
  });
});

describe("producidoPorBobinas", () => {
  const lista = [b(1, { extrusionTramoId: 10, impresionTramoId: 20 }), b(2, { extrusionTramoId: 10, kg: 84 }), b(3, { extrusionTramoId: 11 })];
  it("en extrusion suma los kg de las bobinas del tramo", () => {
    expect(producidoPorBobinas(lista, 10, "extrusion", null)).toEqual({ producido: 169, unidad: "kg", cantidad: 2 });
  });
  it("en impresion suma los metros (o los kg si la etapa va en kg)", () => {
    expect(producidoPorBobinas(lista, 20, "impresion", null)).toEqual({ producido: 500, unidad: "m", cantidad: 1 });
    expect(producidoPorBobinas(lista, 20, "impresion", "kg")).toEqual({ producido: 85, unidad: "kg", cantidad: 1 });
  });
  it("confeccion carga las bolsas aparte", () => {
    expect(producidoPorBobinas(lista, 30, "confeccion", null)).toBeNull();
  });
});

describe("bobinasParaMarcar", () => {
  const lista = [b(2, { impresaEn: new Date() }), b(1), b(3, { impresaEn: new Date(), consumidaEn: new Date() })];
  it("impresion: las que faltan imprimir", () => {
    expect(bobinasParaMarcar(lista, "impresion", true).map((x) => x.numero)).toEqual([1]);
  });
  it("confeccion: las impresas sin consumir, o todas si la OT no se imprime", () => {
    expect(bobinasParaMarcar(lista, "confeccion", true).map((x) => x.numero)).toEqual([2]);
    expect(bobinasParaMarcar(lista, "confeccion", false).map((x) => x.numero)).toEqual([1, 2]);
  });
});

describe("peso teorico de la bobina", () => {
  it("usa los kg por metro de la OT (ejemplo de la guia: tubo de 43 cm, 100 micrones)", () => {
    // 0,86 m desplegado x 500 m x 100 um x 0,92 / 1000 = 39,56 kg cada 500 m.
    expect(kgTeoricoBobina(39.56 * 6, 3000, 500)).toBeCloseTo(39.56, 2);
    expect(kgTeoricoBobina(39.56 * 6, 3000, 430)).toBeCloseTo(34.02, 2);
  });
  it("sin kg o metros en la OT no compara", () => {
    expect(kgTeoricoBobina(0, 3000, 500)).toBeNull();
    expect(kgTeoricoBobina(100, 0, 500)).toBeNull();
  });
  it("la diferencia es real menos teorico, con signo", () => {
    expect(diferenciaBobina(31.7, 32.2)).toEqual({ kg: -0.5, fraccion: -0.5 / 32.2 });
    expect(diferenciaBobina(41.06, 39.56)?.kg).toBeCloseTo(1.5, 3);
    expect(diferenciaBobina(30, null)).toBeNull();
  });
});

describe("lo producido sale de las bobinas o se escribe a mano", () => {
  const datos = { extrusion: { mtsPorBobina: 500 } };
  const base = { datos, bobinas: [b(1), b(2, { impresionTramoId: 9 })], sector: "extrusion" as const, tramoAbiertoId: 1, unidadEtapa: null };
  it("extrusion con el tramo abierto: la suma de sus bobinas, aunque todavia no haya", () => {
    expect(cargaPorBobinas(base)).toEqual({ producido: 170, unidad: "kg", cantidad: 2 });
    expect(cargaPorBobinas({ ...base, bobinas: [] })).toEqual({ producido: 0, unidad: "kg", cantidad: 0 });
  });
  it("impresion: por bobinas si la OT tiene; a mano si la extrusion termino sin ninguna", () => {
    const imp = { ...base, sector: "impresion" as const, tramoAbiertoId: 9 };
    expect(cargaPorBobinas(imp)).toEqual({ producido: 500, unidad: "m", cantidad: 1 });
    expect(cargaPorBobinas({ ...imp, bobinas: [] })).toBeNull();
  });
  it("a mano sin tramo abierto (tercero de Asana), sin metros por bobina y en confeccion", () => {
    expect(cargaPorBobinas({ ...base, tramoAbiertoId: null })).toBeNull();
    expect(cargaPorBobinas({ ...base, datos: { extrusion: { mtsPorBobina: null } } })).toBeNull();
    expect(cargaPorBobinas({ ...base, sector: "confeccion" })).toBeNull();
  });
  it("tramos cuyo producido sale de bobinas: extrusion e impresion, no confeccion", () => {
    expect([...tramosConBobinas([b(1), b(2, { impresionTramoId: 9, confeccionTramoId: 12 })])]).toEqual([1, 9]);
  });
});

describe("corregir una bobina de un tramo cerrado", () => {
  it("ajusta el tramo y la etapa por lo mismo", () => {
    expect(ajusteTramoCerrado(100, 180, -100)).toEqual({ tramo: 0, etapa: 80 });
    expect(ajusteTramoCerrado(100, 180, 5.5)).toEqual({ tramo: 105.5, etapa: 185.5 });
  });
  it("si la carga del tramo ya se habia borrado, no descuenta dos veces", () => {
    expect(ajusteTramoCerrado(null, 80, -100)).toBeNull();
    expect(ajusteTramoCerrado(30, 110, -100)).toEqual({ tramo: 0, etapa: 80 });
  });
});
