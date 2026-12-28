import { describe, expect, it } from "vitest";
import {
  aliasDeCliente,
  codigoNuevoParaCliente,
  codigosParaRenglones,
  numeroParaClienteNuevo,
  siguienteNumeroCliente,
  numeroClienteIpn,
  sugerirCodigoArticulo,
  fechaSerialExcel,
  filaDeEncabezadosArticulos,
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

describe("export .xlsx de iPN (Listado de artículos)", () => {
  // Forma real: dos filas de titulo, "Articulo / Detalle", Familia y Categoria, precio con punto decimal y fechas de Excel.
  const TABLA = [
    ["EMPRESA DEMO Listado de artículos", "EMPRESA DEMO Listado de artículos"],
    ["Lista de precios: Clientes", "Lista de precios: Clientes"],
    ["Código", "Articulo / Detalle", "Descripción fiscal", "Marca", "Familia", "Categoría", "% IVA", "Clientes", "Fecha de creación"],
    ["001-Demo-01", "Bs Fondo 30x40/50mic", "Bolsa fiscal", "GP BOLSAS", "Bolsas", "Fondo", "21,00", "1.250", "45616.6899652778"],
    ["E02-GP-099", "Bs Residuo 60x70", "Bs Residuo fiscal", "", "Bolsas", "Fondo", "21,00", "0.15004", ""],
  ];

  it("encuentra los encabezados despues de los titulos y prioriza detalle y categoria", () => {
    const { articulos, resumen, columnas } = mapearTablaIpn(filasDesdeTabla(TABLA), filaDeEncabezadosArticulos(TABLA) + 1);
    expect(columnas).toMatchObject({ codigo: "Código", descripcion: "Articulo / Detalle", categoria: "Categoría", precioLista: "Clientes" });
    expect(columnas.precioLista2).toBeUndefined();
    expect(resumen).toMatchObject({ leidas: 2, validas: 2, categorias: ["Fondo"] });
    expect(articulos[0]).toMatchObject({
      codigo: "001-Demo-01",
      descripcion: "Bs Fondo 30x40/50mic",
      categoria: "Fondo",
      precioLista: 1.25,
      numeroCliente: 1,
      atributos: { Familia: "Bolsas", "Descripción fiscal": "Bolsa fiscal", "% IVA": "21,00", "Fecha de creación": "2024-11-20 16:33" },
    });
    expect(articulos[1].precioLista).toBe(0.15004);
  });

  it("convierte numeros de serie de Excel y deja lo demas", () => {
    expect(fechaSerialExcel("45616.6899652778")).toBe("2024-11-20 16:33");
    expect(fechaSerialExcel("21/11/2024")).toBeNull();
  });

  it("reconoce la lista Proveedores sin tocar las otras", () => {
    const tabla = [
      ["Código", "Articulo / Detalle", "Familia", "Categoría", "Proveedores"],
      ["Tubos-01", "Tubo - 77x8x2000", "Insumos Generales", "Tubos", "3509.999944"],
    ];
    const { articulos, columnas } = mapearTablaIpn(filasDesdeTabla(tabla));
    expect(columnas.precioProveedores).toBe("Proveedores");
    expect(columnas.precioLista).toBeUndefined();
    expect(articulos[0]).toMatchObject({ precioProveedores: 3509.999944, precioLista: null, categoria: "Tubos" });
  });

  it("numera las descartadas segun la fila real del archivo", () => {
    const tabla = [...TABLA, ["", "Sin codigo", "", "", "", "", "", "", ""]];
    const { resumen } = mapearTablaIpn(filasDesdeTabla(tabla), filaDeEncabezadosArticulos(tabla) + 1);
    expect(resumen.descartadas).toEqual([{ fila: 6, motivo: "Fila sin código." }]);
  });
});

describe("sugerirCodigoArticulo", () => {
  const catalogo = ["634-Javier-01", "634-Javier-02", "634-Javier-03", "125-Fratelli-01", "033-malva-01", "BOLSA-GENERICA"];
  it("sigue con el apodo y el diseno siguiente del cliente", () => {
    expect(sugerirCodigoArticulo(634, "Folex", catalogo)).toEqual({ codigo: "634-Javier-04", alias: "Javier", diseno: 4, aliasExistente: true });
  });
  it("cuenta los codigos ya usados en el presupuesto", () => {
    expect(sugerirCodigoArticulo(634, "Folex", [...catalogo, "634-Javier-04"]).codigo).toBe("634-Javier-05");
  });
  it("cliente sin articulos: apodo por defecto y diseno 01, numero a 3 digitos", () => {
    expect(sugerirCodigoArticulo(33, "Malva", ["125-Fratelli-01"])).toEqual({ codigo: "033-Malva-01", alias: "Malva", diseno: 1, aliasExistente: false });
  });
  it("con varios apodos usa el mas repetido", () => {
    expect(sugerirCodigoArticulo(490, "X", ["490-AP-01", "490-AP-BS-06", "490-AP-BS-05"]).codigo).toBe("490-AP-BS-07");
  });
  it("arma el apodo desde el nombre del cliente", () => {
    expect(aliasDeCliente({ razonSocial: "Folex - Javier" })).toBe("Folex");
    expect(aliasDeCliente({ nombreFantasia: "Panadería Ñandú", razonSocial: "SRL" })).toBe("Panaderia");
    expect(aliasDeCliente({ nombreFantasia: " ", razonSocial: "123 celepan s.a." })).toBe("Celepan");
  });
  it("lee el numero de cliente de iPN", () => {
    expect(numeroClienteIpn("634")).toBe(634);
    expect(numeroClienteIpn(" 033 ")).toBe(33);
    expect(numeroClienteIpn("C-12")).toBeNull();
    expect(numeroClienteIpn(null)).toBeNull();
  });
});

describe("numero de cliente nuevo", () => {
  it("sigue al mayor numero comun, sin los especiales ni los codigos largos", () => {
    expect(siguienteNumeroCliente(["634", "636", "082", "1000", "1100", "0001933642", null, "abc"])).toBe(637);
    expect(siguienteNumeroCliente([])).toBe(1);
  });
  it("saltea los numeros que ya usan codigos de diseño de clientes que no estan cargados", () => {
    const disenos = ["632-CIMESMARILO-01", "633-Roberto-01", "634-Javier-01", "888-Nadalin-01", "001661"];
    expect(siguienteNumeroCliente(["630", "631"], disenos)).toBe(635);
    expect(siguienteNumeroCliente(["630", "632"], disenos)).toBe(635);
    expect(siguienteNumeroCliente(["630"], ["700-Sebastian-01"])).toBe(631);
  });
});

describe("codigo de un diseño nuevo en la OT", () => {
  const usados = ["082-Lbologna-06", "082-Lbologna-02", "637-Brina-01"];
  it("con el numero de iPN del cliente sigue su numeracion y su apodo", () => {
    expect(codigoNuevoParaCliente({ codigo: "082", razonSocial: "La Bologna SRL" }, 700, usados)).toEqual({ codigo: "082-Lbologna-07", numero: 82, numeroNuevo: false });
  });
  it("un cliente sin numero usa el proximo, con el apodo de su nombre", () => {
    expect(codigoNuevoParaCliente({ codigo: null, razonSocial: "Lucas Gigliotti" }, 700, usados)).toEqual({ codigo: "700-Lucas-01", numero: 700, numeroNuevo: true });
    expect(codigoNuevoParaCliente({ codigo: "C-15", razonSocial: "X", nombreFantasia: "Tienda Sol" }, 700, usados).codigo).toBe("700-Tienda-01");
  });
});

describe("numero para un cliente que no tenia", () => {
  it("toma el numero del codigo si esta libre", () => {
    expect(numeroParaClienteNuevo("700-Lucas-01", new Set([82, 637]), 638)).toEqual({ codigo: "700-Lucas-01", numero: 700 });
  });
  it("si otro cliente lo tomo, reescribe el codigo con el siguiente", () => {
    expect(numeroParaClienteNuevo("638-Lucas-01", new Set([82, 638]), 639)).toEqual({ codigo: "639-Lucas-01", numero: 639 });
  });
  it("un codigo escrito a mano con otro formato no asigna numero", () => {
    expect(numeroParaClienteNuevo("BOLSA-ROJA", new Set(), 1)).toBeNull();
    expect(numeroParaClienteNuevo("700-Lucas", new Set(), 1)).toBeNull(); // sin numero de diseño
    expect(numeroParaClienteNuevo("1000-Particular-01", new Set(), 1)).toBeNull(); // especiales, fuera de 1 a 999
  });
});

describe("codigos de articulo de la nota de venta", () => {
  const brina = { numeroCliente: 637, alias: "Brina", catalogo: new Set<string>(), usados: [] as string[] };
  it("primer diseño del cliente: 01; dos diseños nuevos: 01 y 02", () => {
    expect(codigosParaRenglones(brina, [{ codigo: "", conArticulo: true }])).toEqual([{ codigo: "637-Brina-01", nuevo: true }]);
    expect(codigosParaRenglones(brina, [{ codigo: "", conArticulo: true }, { codigo: "", conArticulo: true }]).map((r) => r.codigo)).toEqual([
      "637-Brina-01",
      "637-Brina-02",
    ]);
  });
  it("un cliente con diseños sigue su numeracion y su apodo", () => {
    const ctx = { numeroCliente: 82, alias: "La", catalogo: new Set(["082-Lbologna-06", "082-Lbologna-02"]), usados: ["082-Lbologna-06", "082-Lbologna-02"] };
    expect(codigosParaRenglones(ctx, [{ codigo: "", conArticulo: true }])).toEqual([{ codigo: "082-Lbologna-07", nuevo: true }]);
  });
  it("un codigo del catalogo se reusa (diseño repetido) y no se crea de nuevo", () => {
    const ctx = { numeroCliente: 82, alias: "La", catalogo: new Set(["082-Lbologna-06"]), usados: ["082-Lbologna-06"] };
    expect(codigosParaRenglones(ctx, [{ codigo: "082-Lbologna-06", conArticulo: true }])).toEqual([{ codigo: "082-Lbologna-06", nuevo: false }]);
  });
  it("respeta el codigo sugerido con el numero del cliente; uno ajeno se reemplaza", () => {
    expect(codigosParaRenglones(brina, [{ codigo: "637-Brina-03", conArticulo: true }])).toEqual([{ codigo: "637-Brina-03", nuevo: true }]);
    expect(codigosParaRenglones(brina, [{ codigo: "999-Otro-01", conArticulo: true }])).toEqual([{ codigo: "637-Brina-01", nuevo: true }]);
  });
  it("el polimero y los renglones sueltos no llevan articulo", () => {
    expect(codigosParaRenglones(brina, [{ codigo: "", conArticulo: false }, { codigo: "X1", conArticulo: false }])).toEqual([
      { codigo: null, nuevo: false },
      { codigo: "X1", nuevo: false },
    ]);
  });
});
