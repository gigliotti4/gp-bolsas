import { describe, expect, it } from "vitest";
import { etiquetasDeColumnas, etiquetasDeFila } from "./tablas";

describe("tablas como tarjetas", () => {
  it("toma el nombre de cada columna, tambien las que abarcan varias", () => {
    expect(etiquetasDeColumnas([{ texto: " Número ", colSpan: 1 }, { texto: "Kg\n aprox.", colSpan: 2 }, { texto: "", colSpan: 1 }])).toEqual([
      "Número",
      "Kg aprox.",
      "Kg aprox.",
      "",
    ]);
  });

  it("cada celda lleva la etiqueta de la columna en que empieza", () => {
    const e = ["Número", "Cliente", "Total", ""];
    expect(etiquetasDeFila(e, [1, 1, 1, 1])).toEqual(["Número", "Cliente", "Total", ""]);
    expect(etiquetasDeFila(e, [2, 1, 1])).toEqual(["Número", "Total", ""]);
    // Una fila entera (vacio o total general) va sin etiqueta.
    expect(etiquetasDeFila(e, [4])).toEqual([""]);
    // Mas celdas que columnas: las de sobra, sin etiqueta.
    expect(etiquetasDeFila(["A"], [1, 1])).toEqual(["A", ""]);
  });
});
