import { describe, expect, it } from "vitest";
import {
  aplanar,
  cambiosOt,
  cambiosPresupuesto,
  diferencias,
  etiquetaCampo,
  resumenEdicion,
  textoValor,
  type OtParaHistorial,
  type PresupuestoParaHistorial,
} from "./historial";

describe("aplanar y textoValor", () => {
  it("aplana objetos y arrays con indices desde 1", () => {
    expect(aplanar({ a: { b: 1 }, c: ["x", "y"], d: [] })).toEqual({ "a.b": 1, "c.1": "x", "c.2": "y", d: null });
  });
  it("formatea vacios, booleanos y numeros a la argentina", () => {
    expect(textoValor(null)).toBe("—");
    expect(textoValor("  ")).toBe("—");
    expect(textoValor(true)).toBe("Sí");
    expect(textoValor(1234.5)).toBe("1.234,5");
    expect(textoValor(Number.NaN)).toBe("—");
  });
});

describe("diferencias", () => {
  it("devuelve solo lo que cambio, con vacio y null como iguales", () => {
    expect(diferencias({ a: 1, b: "", c: true }, { a: 2, b: null, c: true })).toEqual([{ campo: "A", antes: "1", despues: "2" }]);
  });
  it("detecta campos agregados y quitados", () => {
    expect(diferencias({ a: 1 }, { b: 2 })).toEqual([
      { campo: "A", antes: "1", despues: "—" },
      { campo: "B", antes: "—", despues: "2" },
    ]);
  });
  it("ignora rutas pedidas", () => {
    expect(diferencias({ x: { y: 1 }, z: 1 }, { x: { y: 2 }, z: 1 }, { ignorar: ["x"] })).toEqual([]);
  });
  it("etiqueta con secciones conocidas y camelCase", () => {
    expect(etiquetaCampo("extrusion.colorFilm")).toBe("Extrusión · Color film");
    expect(etiquetaCampo("impresion.tintas.2")).toBe("Impresión · Tinta · 2");
  });
});

const presupuesto = (cambios: Partial<PresupuestoParaHistorial> = {}): PresupuestoParaHistorial => ({
  cliente: "Ludo",
  condicion: "Contado",
  conFactura: true,
  cobraPolimero: false,
  validezDias: 7,
  notas: null,
  dolar: 1450.004,
  items: [{ descripcion: "Bolsa 30x40", codigoInterno: "486-01", cantidad: 5000, precio: 114.904, entrada: { ancho: 30, largo: 40 } }],
  ...cambios,
});

describe("cambiosPresupuesto", () => {
  it("sin cambios no devuelve nada (el dolar se compara a centavos)", () => {
    expect(cambiosPresupuesto(presupuesto(), presupuesto({ dolar: 1450.001 }))).toEqual([]);
  });
  it("anota el polimero: cobro, metros y medida del diseño", () => {
    const despues = presupuesto({
      cobraPolimero: true,
      items: [
        {
          descripcion: "Bolsa 30x40",
          codigoInterno: "486-01",
          cantidad: 5000,
          precio: 114.904,
          entrada: { ancho: 30, largo: 40, metros: 1500, polimero: { ancho: 25, largo: 25 } },
        },
      ],
    });
    expect(cambiosPresupuesto(presupuesto(), despues)).toEqual([
      { campo: "Cobrar polímero", antes: "No", despues: "Sí" },
      { campo: "Ítem 1 · Metros a producir", antes: "—", despues: "1.500" },
      { campo: "Ítem 1 · Polímero · Ancho del diseño", antes: "—", despues: "25" },
      { campo: "Ítem 1 · Polímero · Largo del diseño", antes: "—", despues: "25" },
    ]);
  });
  it("muestra cambios de cabecera y de cada item", () => {
    const despues = presupuesto({
      condicion: "30 días",
      items: [{ descripcion: "Bolsa 30x40", codigoInterno: "486-01", cantidad: 6000, precio: 110, entrada: { ancho: 30, largo: 45 } }],
    });
    expect(cambiosPresupuesto(presupuesto(), despues)).toEqual([
      { campo: "Condición", antes: "Contado", despues: "30 días" },
      { campo: "Ítem 1 · Cantidad", antes: "5.000", despues: "6.000" },
      { campo: "Ítem 1 · Precio", antes: "114,9", despues: "110" },
      { campo: "Ítem 1 · Largo", antes: "40", despues: "45" },
    ]);
  });
  it("marca items agregados y quitados", () => {
    const base = presupuesto();
    const conDos = presupuesto({ items: [...base.items, { ...base.items[0], descripcion: "Bobina" }] });
    expect(cambiosPresupuesto(base, conDos)).toEqual([{ campo: "Ítem 2", antes: "—", despues: "Agregado: Bobina" }]);
    expect(cambiosPresupuesto(conDos, base)).toEqual([{ campo: "Ítem 2", antes: "Bobina", despues: "Quitado" }]);
  });
});

describe("cambiosOt", () => {
  const ot = (cambios: Partial<OtParaHistorial> = {}): OtParaHistorial => ({
    cliente: "Ludo",
    oc: null,
    trabajo: "Empanada",
    codigoInterno: "486-01",
    fechaEntrega: "2026-12-20",
    datos: { extrusion: { medida: 30, metros: 10000, pctLineal: 20 }, impresion: { colores: 1, tintas: ["Azul"] } },
    ...cambios,
  });
  it("compara cabecera y datos de la planilla", () => {
    const despues = ot({
      fechaEntrega: "2026-12-22",
      datos: { extrusion: { medida: 30, metros: 12000, pctLineal: 20 }, impresion: { colores: 2, tintas: ["Azul", "Rojo"] } },
    });
    expect(cambiosOt(ot(), despues)).toEqual([
      { campo: "Fecha de entrega", antes: "2026-12-20", despues: "2026-12-22" },
      { campo: "Extrusión · Metros", antes: "10.000", despues: "12.000" },
      { campo: "Impresión · Colores", antes: "1", despues: "2" },
      { campo: "Impresión · Tinta · 2", antes: "—", despues: "Rojo" },
    ]);
  });
});

describe("resumenEdicion", () => {
  it("cuenta los cambios", () => {
    expect(resumenEdicion("la OT", [])).toBe("Guardó la OT sin cambios");
    expect(resumenEdicion("la OT", [{ campo: "A", antes: "1", despues: "2" }])).toBe("Editó la OT (1 cambio)");
  });
});
