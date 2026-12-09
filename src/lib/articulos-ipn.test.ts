import { describe, expect, it } from "vitest";
import {
  filasDesdeTabla,
  mapearEncabezados,
  mapearFilaIpn,
  mapearTablaIpn,
  normalizarEncabezado,
  parsearCodigoArticulo,
  parsearCsv,
} from "./articulos-ipn";

/** Muestra con las columnas vistas en la pantalla de articulos de iPN. */
const CSV = `Código;Descripción;Categoría;Marca;Clientes;Ferva - Dema;Stock;Material
123-Farmacia Demo-01;"Bolsa 30x40 40mic 2 col, Bs Tubo+Fondo";Bolsas impresas;GP BOLSAS;1.250,50;1.100,00;-5000;PEBD
123-Farmacia Demo-02;Bolsa 20x30 cristal;Bolsas lisas;GP BOLSAS;800;;-200;
;Fila sin codigo;;;;;;
45-Ferreteria Lopez;Bobina 50 cm 60 mic;Bobinas;GP BOLSAS;2.000;;0;
123-Farmacia Demo-01;Repetido;Bolsas impresas;GP BOLSAS;1;;;`;

describe("parsearCodigoArticulo", () => {
  it("separa cliente, nombre y diseno", () => {
    expect(parsearCodigoArticulo("123-Farmacia Demo-02")).toEqual({ numeroCliente: 123, nombre: "Farmacia Demo", diseno: 2 });
    expect(parsearCodigoArticulo("45-Ferreteria Lopez")).toEqual({ numeroCliente: 45, nombre: "Ferreteria Lopez", diseno: null });
    expect(parsearCodigoArticulo("BOB-50")).toBeNull();
  });
});

describe("encabezados", () => {
  it("normaliza tildes, puntos y mayusculas", () => {
    expect(normalizarEncabezado("Descripción ")).toBe("descripcion");
    expect(normalizarEncabezado("Cód. Artículo")).toBe("cod articulo");
  });

  it("mapea las columnas conocidas y deja el resto como atributos", () => {
    const mapa = mapearEncabezados(["Código", "Descripción", "Categoría", "Clientes", "Ferva - Dema", "Material"]);
    expect(mapa).toEqual({ codigo: "Código", descripcion: "Descripción", categoria: "Categoría", precioLista: "Clientes", precioLista2: "Ferva - Dema" });
  });
});

describe("parsearCsv", () => {
  it("respeta comillas con el separador adentro y detecta el ;", () => {
    const tabla = parsearCsv(CSV);
    expect(tabla[0]).toHaveLength(8);
    expect(tabla[1][1]).toBe("Bolsa 30x40 40mic 2 col, Bs Tubo+Fondo");
  });

  it("acepta coma como separador y BOM", () => {
    expect(parsearCsv('﻿a,b\n1,"x,y"')).toEqual([
      ["a", "b"],
      ["1", "x,y"],
    ]);
  });
});

describe("mapearFilaIpn", () => {
  it("arma el articulo con precios en formato argentino y atributos sueltos", () => {
    const filas = filasDesdeTabla(parsearCsv(CSV));
    const r = mapearFilaIpn(filas[0]);
    expect(r.ok && r.articulo).toMatchObject({
      codigo: "123-Farmacia Demo-01",
      categoria: "Bolsas impresas",
      marca: "GP BOLSAS",
      precioLista: 1250.5,
      precioLista2: 1100,
      numeroCliente: 123,
      atributos: { Material: "PEBD" },
    });
  });

  it("descarta filas sin codigo", () => {
    expect(mapearFilaIpn({ Código: "", Descripción: "x" })).toEqual({ ok: false, motivo: "Fila sin código." });
  });
});

describe("mapearTablaIpn", () => {
  it("resume validas, descartadas, categorias y codigos sin cliente", () => {
    const { articulos, resumen } = mapearTablaIpn(filasDesdeTabla(parsearCsv(CSV)));
    expect(articulos.map((a) => a.codigo)).toEqual(["123-Farmacia Demo-01", "123-Farmacia Demo-02", "45-Ferreteria Lopez"]);
    expect(resumen.leidas).toBe(5);
    expect(resumen.descartadas).toEqual([
      { fila: 4, motivo: "Fila sin código." },
      { fila: 6, motivo: "Código repetido: 123-Farmacia Demo-01" },
    ]);
    expect(resumen.categorias).toEqual(["Bobinas", "Bolsas impresas", "Bolsas lisas"]);
    expect(resumen.sinCliente).toEqual([]);
  });
});
