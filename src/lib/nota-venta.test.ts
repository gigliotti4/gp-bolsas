import { describe, expect, it } from "vitest";
import type { ItemEntrada } from "./pricing/types";
import {
  cambiosNotaVenta,
  cantidadSugeridaNv,
  edicionNotaVentaSchema,
  totalAFacturar,
  condicionVentaSugerida,
  descripcionSugerida,
  domicilioCliente,
  enteroEnLetras,
  esFechaReal,
  formatearNumeroNotaVenta,
  importeEnLetras,
  datosClienteNvSchema,
  notaVentaSchema,
  numeroDeTextoNv,
  renglonDesdeItem,
  renglonPolimero,
  siguienteNumeroNotaVenta,
  subtotalRenglon,
  totalNotaVenta,
} from "./nota-venta";

const entrada: ItemEntrada = {
  unidadVenta: "Unid",
  ancho: 24,
  largo: 15,
  micrones: 20,
  material: "A/D",
  masterPct: 0,
  colorMaster: "Natural",
  colores: 0,
  caras: 1,
  confeccion: "Bs Tubo",
  adicional: "Lateral",
  extra: 0,
  margen: 0.15,
};

describe("numeracion", () => {
  it("formatea como iPN", () => {
    expect(formatearNumeroNotaVenta(1, 533)).toBe("0001-00000533");
  });
  it("sigue la numeracion de iPN y despues la propia", () => {
    expect(siguienteNumeroNotaVenta(null)).toBe(534);
    expect(siguienteNumeroNotaVenta(534)).toBe(535);
    expect(siguienteNumeroNotaVenta(12)).toBe(534);
  });
});

describe("borrador desde el presupuesto", () => {
  it("arma la descripcion con medida, material, impresion y confeccion", () => {
    expect(descripcionSugerida(entrada, "Bs:P/separadores")).toBe(
      "Bs:P/separadores - A/D Natural de 24x15/20 mic - SIN IMPRESIÓN - Bs Tubo / Lateral",
    );
    expect(descripcionSugerida({ ...entrada, fuelle: 6, colores: 2, caras: 2, confeccion: "", adicional: "" }, null)).toBe(
      "A/D Natural de 24x15+6/20 mic - 2 colores 2 caras",
    );
  });
  it("un item con categoria usa su descripcion armada; sin descripcion, la arma", () => {
    const nuevo = { ...entrada, categoria: "bobina" as const, tipo: "Lamina" as const, largo: 0, metrosBobina: 500, confeccion: "Bobina", adicional: "" };
    expect(descripcionSugerida(nuevo, "Bob Lámina Natural A/D de 24x500Mts/20mic - Sin Imp - Sin Conf")).toBe(
      "Bob Lámina Natural A/D de 24x500Mts/20mic - Sin Imp - Sin Conf",
    );
    expect(descripcionSugerida(nuevo, null)).toBe("Bob Lámina Natural A/D de 24x500Mts/20mic - Sin Imp - Sin Conf");
  });

  it("precarga codigo, cantidad, unidad y precio a centavos", () => {
    const r = renglonDesdeItem({ id: 7, codigoInterno: "634-Javier-03", descripcion: null, cantidad: 14667, precio: 15.051740028956466, entrada });
    expect(r).toMatchObject({ presupuestoItemId: 7, codigo: "634-Javier-03", cantidad: 14667, unidad: "Unid", precio: 15.05 });
  });
  it("arma el renglon del polimero a centavos", () => {
    expect(renglonPolimero(94199.954)).toEqual({ presupuestoItemId: null, codigo: "", descripcion: "Polímero", cantidad: 1, unidad: "Unid", precio: 94199.95 });
  });
  it("sugiere la condicion de venta", () => {
    expect(condicionVentaSugerida("Contado")).toBe("Contado");
    expect(condicionVentaSugerida("30 dias")).toBe("Cuenta corriente");
    expect(condicionVentaSugerida("30 dias", " Contado ")).toBe("Contado");
  });
  it("arma el domicilio como iPN", () => {
    const base = { direccion: "Lavalle 550, Bernal", localidad: "Quilmes", codigoPostal: "1876", provincia: "Buenos Aires" };
    expect(domicilioCliente(base)).toBe("Lavalle 550, Bernal, Quilmes (1876), Buenos Aires");
    expect(domicilioCliente({ direccion: null, localidad: null, codigoPostal: null, provincia: null, direccionFiscal: "Mitre 10", provinciaFiscal: "CABA" })).toBe("Mitre 10, CABA");
    expect(domicilioCliente({ direccion: " ", localidad: null, codigoPostal: null, provincia: null })).toBeNull();
  });
});

describe("importes", () => {
  it("reproduce la nota de venta 0001-00000533 de iPN", () => {
    const renglones = [
      { cantidad: 20000, precio: 8 },
      { cantidad: 18333, precio: 10 },
      { cantidad: 14667, precio: 15.05 },
    ];
    expect(subtotalRenglon(14667, 15.05)).toBe(220738.35);
    expect(totalNotaVenta(renglones)).toBe(564068.35);
    expect(importeEnLetras(564068.35)).toBe("Son Pesos QUINIENTOS SESENTA Y CUATRO MIL SESENTA Y OCHO CON 35/100.-");
  });
  it("escribe enteros en letras", () => {
    expect(enteroEnLetras(0)).toBe("CERO");
    expect(enteroEnLetras(100)).toBe("CIEN");
    expect(enteroEnLetras(101)).toBe("CIENTO UNO");
    expect(enteroEnLetras(21)).toBe("VEINTIUNO");
    expect(enteroEnLetras(1000)).toBe("MIL");
    expect(enteroEnLetras(21000)).toBe("VEINTIUN MIL");
    expect(enteroEnLetras(31_001)).toBe("TREINTA Y UN MIL UNO");
    expect(enteroEnLetras(100_000)).toBe("CIEN MIL");
    expect(enteroEnLetras(1_000_000)).toBe("UN MILLON");
    expect(enteroEnLetras(2_500_000)).toBe("DOS MILLONES QUINIENTOS MIL");
    expect(enteroEnLetras(21_000_015)).toBe("VEINTIUN MILLONES QUINCE");
  });
  it("redondea los centavos", () => {
    expect(importeEnLetras(10)).toBe("Son Pesos DIEZ CON 00/100.-");
    expect(importeEnLetras(0.999)).toBe("Son Pesos UNO CON 00/100.-");
  });
});

describe("validacion", () => {
  const base = {
    presupuestoId: 3,
    fecha: "2026-12-09",
    condicionVenta: "Cuenta corriente",
    condicionEntrega: "Retira el cliente",
    observaciones: "Cantidades mas/menos",
    renglones: [{ presupuestoItemId: 1, codigo: "634-Javier-01", descripcion: "Bobina", cantidad: "20.000", unidad: "Unid", precio: "8" }],
    cliente: { direccion: "Lavalle 550" },
  };
  it("entiende numeros con punto de miles y coma decimal", () => {
    expect(numeroDeTextoNv("18.333")).toBe(18333);
    expect(numeroDeTextoNv("15.05")).toBe(15.05);
    expect(numeroDeTextoNv("18.333,5")).toBe(18333.5);
    expect(numeroDeTextoNv("15,05")).toBe(15.05);
    const r = notaVentaSchema.safeParse({ ...base, renglones: [{ ...base.renglones[0], cantidad: "20000", precio: "15,05" }] });
    expect(r.success && r.data.renglones[0]).toMatchObject({ cantidad: 20000, precio: 15.05 });
  });
  it("rechaza cantidad vacia o cero y la nota sin renglones", () => {
    expect(notaVentaSchema.safeParse({ ...base, renglones: [{ ...base.renglones[0], cantidad: "" }] }).success).toBe(false);
    expect(notaVentaSchema.safeParse({ ...base, renglones: [{ ...base.renglones[0], cantidad: "0" }] }).success).toBe(false);
    expect(notaVentaSchema.safeParse({ ...base, renglones: [] }).success).toBe(false);
  });
});

describe("datos del cliente para la nota de venta", () => {
  const base = { direccion: " Lavalle 550 ", localidad: "Quilmes", codigoPostal: "1876", provincia: "", telefono: "11 5555-1234" };
  it("con factura pide CUIT valido y condicion frente al IVA", () => {
    const s = datosClienteNvSchema(true);
    const ok = s.safeParse({ ...base, cuit: "27-27769105-7", condicionIva: "Monotributo" });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data).toMatchObject({ direccion: "Lavalle 550", cuit: "27277691057" });
    }
    expect(s.safeParse({ ...base, cuit: "27-27769105-8", condicionIva: "Monotributo" }).error?.issues[0].message).toContain("CUIT");
    expect(s.safeParse({ ...base, cuit: "27277691057", condicionIva: "" }).error?.issues[0].message).toContain("IVA");
  });
  it("sin factura pide tipo y numero de documento", () => {
    const s = datosClienteNvSchema(false);
    const ok = s.safeParse({ ...base, tipoDocumento: "DNI", numeroDocumento: "30.123.456" });
    expect(ok.success && ok.data).toMatchObject({ numeroDocumento: "30123456" });
    expect(s.safeParse({ ...base, tipoDocumento: "DNI", numeroDocumento: "123" }).success).toBe(false);
    expect(s.safeParse({ ...base, tipoDocumento: "", numeroDocumento: "30123456" }).success).toBe(false);
  });
  it("direccion, localidad, codigo postal y telefono son obligatorios", () => {
    const s = datosClienteNvSchema(false);
    const doc = { tipoDocumento: "DNI", numeroDocumento: "30123456" };
    for (const campo of ["direccion", "localidad", "codigoPostal", "telefono"] as const) {
      expect(s.safeParse({ ...base, ...doc, [campo]: "  " }).success, campo).toBe(false);
    }
    expect(s.safeParse({ ...base, ...doc }).success).toBe(true);
  });
});

describe("esFechaReal", () => {
  it("acepta fechas del calendario y rechaza las imposibles", () => {
    expect(esFechaReal("2026-12-16")).toBe(true);
    expect(esFechaReal("2028-02-29")).toBe(true);
    expect(esFechaReal("2026-02-29")).toBe(false);
    expect(esFechaReal("2026-13-01")).toBe(false);
    expect(esFechaReal("2026-04-31")).toBe(false);
    expect(esFechaReal("1999-12-31")).toBe(false);
  });
});

describe("modificar una nota emitida", () => {
  const etapa = (orden: number, estado: string, producido: number | null, unidadProducido: string | null) => ({ orden, estado, producido, unidadProducido });

  it("sugiere lo remitido antes que lo producido", () => {
    const r = cantidadSugeridaNv("Unid", [{ cantidad: 2000, kg: 50 }, { cantidad: 1520, kg: 40 }], [etapa(3, "terminada", 3600, "unidades")]);
    expect(r).toEqual({ cantidad: 3520, origen: "remitido" });
    expect(cantidadSugeridaNv("Kg", [{ cantidad: 2000, kg: 50.5 }], [])).toEqual({ cantidad: 50.5, origen: "remitido" });
  });

  it("sin remitos usa la ultima etapa terminada si esta en la misma unidad", () => {
    const etapas = [etapa(1, "terminada", 120, "kg"), etapa(3, "terminada", 3600, "unidades"), etapa(2, "terminada", 900, "m")];
    expect(cantidadSugeridaNv("Unid", [], etapas)).toEqual({ cantidad: 3600, origen: "producido" });
    // La ultima terminada es confeccion (unidades): no sirve para un renglon en kg.
    expect(cantidadSugeridaNv("Kg", [], etapas)).toBeNull();
    expect(cantidadSugeridaNv("Unid", [], [etapa(3, "en_curso", null, null)])).toBeNull();
  });

  it("factura el total de las notas emitidas, o el del presupuesto si no hay", () => {
    expect(totalAFacturar(1000, [])).toBe(1000);
    expect(totalAFacturar(1000, [{ estado: "emitida", total: 1100.5 }])).toBe(1100.5);
    expect(totalAFacturar(1000, [{ estado: "anulada", total: 900 }])).toBe(1000);
    expect(totalAFacturar(1000, [{ estado: "anulada", total: 900 }, { estado: "emitida", total: 1200 }])).toBe(1200);
  });

  it("arma los cambios para el historial", () => {
    const base = {
      fecha: "2026-12-16",
      condicionVenta: "Contado",
      condicionEntrega: "Retira el cliente",
      observaciones: null,
      total: 615671.76,
      renglones: [
        { presupuestoItemId: 7, descripcion: "Bolsa 40x30", cantidad: 3333, unidad: "Unid", precio: 184.72 },
        { presupuestoItemId: null, descripcion: "Polímero", cantidad: 1, unidad: "Unid", precio: 1000 },
      ],
    };
    const despues = {
      ...base,
      total: 650214.4,
      renglones: [
        { presupuestoItemId: 7, descripcion: "Bolsa 40x30", cantidad: 3520, unidad: "Unid", precio: 184.72 },
        { presupuestoItemId: null, descripcion: "Flete", cantidad: 1, unidad: "Unid", precio: 5000 },
      ],
    };
    const c = cambiosNotaVenta(base, despues);
    expect(c.map((x) => x.campo)).toEqual(["Bolsa 40x30: cantidad", "Renglón agregado: Flete", "Renglón quitado: Polímero", "Total"]);
    expect(c[0]).toMatchObject({ antes: "3.333 u.", despues: "3.520 u." });
    expect(cambiosNotaVenta(base, base)).toEqual([]);
  });

  it("valida la edicion sin pedir cliente ni presupuesto", () => {
    const r = edicionNotaVentaSchema.safeParse({
      notaId: 3,
      fecha: "2026-12-16",
      condicionVenta: "Contado",
      condicionEntrega: "Retira el cliente",
      observaciones: "",
      renglones: [{ presupuestoItemId: 7, codigo: "205-Super-01", descripcion: "Bolsa", cantidad: "3.520", unidad: "Unid", precio: "184,72" }],
    });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.renglones[0].cantidad).toBe(3520);
    expect(edicionNotaVentaSchema.safeParse({ notaId: 3, fecha: "2026-02-30", condicionVenta: "x", condicionEntrega: "y", observaciones: "", renglones: [] }).success).toBe(false);
  });
});

describe("controles del revisor", () => {
  const renglon = { presupuestoItemId: 7, codigo: "", descripcion: "Bolsa", cantidad: "10", unidad: "Unid", precio: "1,005" };
  const nota = { notaId: 1, fecha: "2026-12-16", condicionVenta: "Contado", condicionEntrega: "Retira", observaciones: "" };

  it("redondea bien 1,005 a centavos", () => {
    expect(subtotalRenglon(1, 1.005)).toBe(1.01);
    expect(subtotalRenglon(3333, 184.72)).toBe(615671.76);
  });

  it("el precio admite hasta 2 decimales", () => {
    expect(edicionNotaVentaSchema.safeParse({ ...nota, renglones: [renglon] }).success).toBe(false);
    expect(edicionNotaVentaSchema.safeParse({ ...nota, renglones: [{ ...renglon, precio: "1,01" }] }).success).toBe(true);
  });

  it("no deja el mismo item en dos renglones", () => {
    const r = edicionNotaVentaSchema.safeParse({ ...nota, renglones: [{ ...renglon, precio: "1" }, { ...renglon, precio: "2" }] });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].message).toMatch(/dos renglones/);
  });

  it("en una OT de bobinas la cantidad del remito son kg", () => {
    const rem = [{ cantidad: 350, kg: null }];
    expect(cantidadSugeridaNv("Unid", rem, [], true)).toBeNull();
    expect(cantidadSugeridaNv("Kg", rem, [], true)).toEqual({ cantidad: 350, origen: "remitido" });
  });

  it("si un remito no trae el dato, no sugiere una suma corta", () => {
    expect(cantidadSugeridaNv("Kg", [{ cantidad: 10, kg: 100 }, { cantidad: 5, kg: null }], [])).toBeNull();
  });

  it("lo producido se sugiere solo con todas las etapas terminadas", () => {
    const etapas = [
      { orden: 1, estado: "terminada", producido: 120, unidadProducido: "kg" },
      { orden: 3, estado: "en_curso", producido: null, unidadProducido: null },
    ];
    expect(cantidadSugeridaNv("Kg", [], etapas)).toBeNull();
  });
});
