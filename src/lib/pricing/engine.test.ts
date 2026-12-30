import { describe, expect, it } from "vitest";
import { calcularItem, costoPolimero, precioVenta } from "./engine";
import { PARAMETROS_USD_DEFECTO, POLIMERO_CM2_DEFECTO, tarifasDesdeUsd } from "./tarifas";
import { PricingError, type ItemEntrada } from "./types";

/**
 * Casos reales: las 4 cotizaciones del cliente (Excel, hoja Calculo).
 * Los valores esperados son los que el Excel tenia calculados en cache, para
 * la condicion "30 dias", vendiendo por unidad y "Sin Factura".
 */

function item(parcial: Partial<ItemEntrada>): ItemEntrada {
  return {
    unidadVenta: "Unid",
    ancho: 0,
    largo: 0,
    micrones: 0,
    material: "B/D",
    masterPct: 0,
    colorMaster: "",
    colores: 0,
    caras: 1,
    confeccion: "",
    adicional: "",
    extra: 0,
    margen: 0.15,
    ...parcial,
  };
}

const SIN_FACTURA = { conFactura: false };

describe("motor de cotizacion vs. Excel de GP Bolsas", () => {
  it("Farmacia (dolar 1630): camiseta 15x25 fuelle 3, 20 mic, 1 color", () => {
    const t = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1630);
    const r = calcularItem(
      item({
        ancho: 15,
        largo: 25,
        fuelle: 3,
        micrones: 20,
        masterPct: 0.07,
        colorMaster: "Bco",
        colores: 1,
        caras: 1,
        confeccion: "Bs C/Fuelle",
        adicional: "Camiseta",
      }),
      t,
      SIN_FACTURA,
    );
    expect(r.kgPor1000m).toBeCloseTo(5.52, 6);
    expect(r.unidPor1000m).toBe(4000);
    expect(r.desglose.material).toBeCloseTo(29155.643088, 4);
    expect(r.desglose.fason).toBeCloseTo(8259.7968, 4);
    expect(r.desglose.impresion).toBeCloseTo(39336.627, 3);
    expect(r.desglose.master).toBeCloseTo(6487.2696, 4);
    expect(r.costoConMargen).toBeCloseTo(95725.2369612, 3);
    expect(r.total).toBeCloseTo(99554.246439648, 3);
    expect(r.precioUnidad["Costo"]).toBeCloseTo(24.888561609912003, 6);
    expect(r.precioUnidad["30 dias"]).toBeCloseTo(33.35067255728209, 6);
    expect(r.precioKg["Costo"]).toBeCloseTo(17341.53, 1);
  });

  it("Focu (dolar 1645): rinon 40x25, 60 mic, 2 caras - item 1", () => {
    const t = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1645);
    const r = calcularItem(
      item({
        ancho: 40,
        largo: 25,
        micrones: 60,
        masterPct: 0.07,
        colorMaster: "Bco",
        colores: 1,
        caras: 2,
        confeccion: "Bs Riñon",
        adicional: "Lateral",
      }),
      t,
      SIN_FACTURA,
    );
    expect(r.kgPor1000m).toBeCloseTo(44.16, 6);
    expect(r.desglose.material).toBeCloseTo(235391.572416, 3);
    expect(r.desglose.fason).toBeCloseTo(55572.048, 3);
    expect(r.desglose.impresion).toBeCloseTo(79397.241, 3);
    expect(r.desglose.master).toBeCloseTo(52375.7472, 3);
    expect(r.total).toBeCloseTo(505592.98390473594, 2);
    expect(r.precioUnidad["30 dias"]).toBeCloseTo(169.37364960808654, 6);
  });

  it("Focu (dolar 1645): rinon 50x35, 60 mic, 2 caras - item 2", () => {
    const t = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1645);
    const r = calcularItem(
      item({
        ancho: 50,
        largo: 35,
        micrones: 60,
        masterPct: 0.07,
        colorMaster: "Bco",
        colores: 1,
        caras: 2,
        confeccion: "Bs Riñon",
        adicional: "Lateral",
      }),
      t,
      SIN_FACTURA,
    );
    expect(r.kgPor1000m).toBeCloseTo(55.2, 6);
    expect(r.unidPor1000m).toBeCloseTo(2857.142857, 5);
    expect(r.precioUnidad["30 dias"]).toBeCloseTo(285.2699323114805, 6);
  });

  it("Andrea (dolar 1645): camiseta 40x50 cristal, margen 30%, sin master", () => {
    const t = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1645);
    const r = calcularItem(
      item({
        ancho: 40,
        largo: 50,
        fuelle: 8,
        micrones: 50,
        colorMaster: "Cristal",
        colores: 1,
        caras: 1,
        confeccion: "Bs C/Fuelle",
        adicional: "Camiseta",
        margen: 0.3,
      }),
      t,
      SIN_FACTURA,
    );
    expect(r.kgPor1000m).toBeCloseTo(36.8, 6);
    expect(r.desglose.master).toBe(0);
    expect(r.total).toBeCloseTo(381491.54725135997, 2);
    expect(r.precioUnidad["30 dias"]).toBeCloseTo(255.5993366584112, 6);
  });

  it("Cridbull (dolar 1570): rinon 40x35, 60 mic, master 5%", () => {
    const t = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1570);
    const r = calcularItem(
      item({
        ancho: 40,
        largo: 35,
        micrones: 60,
        masterPct: 0.05,
        colorMaster: "Bco",
        colores: 1,
        caras: 1,
        confeccion: "Bs Riñon",
        adicional: "Lateral",
      }),
      t,
      SIN_FACTURA,
    );
    expect(r.desglose.impresion).toBeCloseTo(37888.65, 1);
    expect(r.desglose.fason).toBeCloseTo(53038.37, 1);
    expect(r.precioUnidad["30 dias"]).toBeCloseTo(197.04812662847897, 6);
  });
});

describe("reglas del motor", () => {
  const t = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1645);
  const base = item({ ancho: 30, largo: 40, micrones: 40, colores: 1 });

  it("con factura no suma IVA al material", () => {
    const sin = calcularItem(base, t, SIN_FACTURA);
    const con = calcularItem(base, t, { conFactura: true });
    expect(sin.desglose.material / con.desglose.material).toBeCloseTo(1.21, 10);
  });

  it("el extra se suma una sola vez, en cualquier item", () => {
    const a = calcularItem(base, t, SIN_FACTURA);
    const b = calcularItem({ ...base, extra: 1000 }, t, SIN_FACTURA);
    expect(b.total - a.total).toBeCloseTo(1000 * 1.04, 6);
  });

  it("el ancho hasta 20 cm usa el fason de menos de 20", () => {
    const r = calcularItem({ ...base, ancho: 20 }, t, SIN_FACTURA);
    expect(r.desglose.fason).toBeCloseTo(r.kgPor1000m * t.fasonMenos20Kg, 6);
  });

  it("vender por kg usa el precio por kg y los multiplicadores de kg", () => {
    const r = calcularItem(base, t, SIN_FACTURA);
    expect(precioVenta(r, "Kg", "30 dias")).toBeCloseTo(
      (r.costoConMargen / r.kgPor1000m) * 1.12,
      6,
    );
  });

  it("el fuelle no modifica el calculo (el ancho ya lo incluye)", () => {
    const a = calcularItem(base, t, SIN_FACTURA);
    const b = calcularItem({ ...base, fuelle: 8 }, t, SIN_FACTURA);
    expect(b.total).toBe(a.total);
  });

  it("falla con medidas invalidas", () => {
    expect(() => calcularItem({ ...base, largo: 0 }, t, SIN_FACTURA)).toThrow(PricingError);
    expect(() => calcularItem({ ...base, ancho: -1 }, t, SIN_FACTURA)).toThrow(PricingError);
  });

  it("un material con nombre de propiedad del objeto no lee el prototipo", () => {
    expect(() => calcularItem({ ...base, material: "constructor" }, t, SIN_FACTURA)).toThrow(/no tiene precio cargado/);
    expect(() => calcularItem({ ...base, material: "toString" }, t, SIN_FACTURA)).toThrow(PricingError);
  });

  it("bobina sin largo: se vende por kilo, no tiene unidades ni confeccion por bolsa", () => {
    const bob = { ...base, categoria: "bobina" as const, largo: 0, unidadVenta: "Kg" as const, confeccion: "Bobina" };
    const r = calcularItem(bob, t, SIN_FACTURA);
    expect(r.unidPor1000m).toBe(0);
    expect(r.desglose.confeccion).toBe(0);
    expect(r.precioUnidad["Costo"]).toBe(0);
    expect(r.kgPor1000m).toBe(calcularItem(base, t, SIN_FACTURA).kgPor1000m);
    expect(() => calcularItem({ ...bob, unidadVenta: "Unid" }, t, SIN_FACTURA)).toThrow(/metros por bobina/);
  });

  it("bobina por unidad: la unidad es la bobina, segun sus metros", () => {
    const bob = { ...base, categoria: "bobina" as const, largo: 0, metrosBobina: 500 };
    const r = calcularItem(bob, t, SIN_FACTURA);
    expect(r.unidPor1000m).toBe(2);
    expect(r.precioUnidad["Costo"]).toBeCloseTo(r.total / 2, 6);
    // Con largo (bolsas en bobina), la confeccion se sigue cobrando por bolsa.
    const conLargo = calcularItem({ ...bob, largo: 40, confeccion: "Bs Tubo" }, t, SIN_FACTURA);
    expect(conLargo.unidPor1000m).toBe(2);
  });

  it("los extras de confeccion suman su tarifa al adicional", () => {
    const solo = calcularItem({ ...base, adicional: "Lateral" }, t, SIN_FACTURA);
    const conExtras = calcularItem(
      { ...base, adicional: "Lateral", perforacion: "Percha", pega: "Inviolable", ultrasonido: true, solapa: true, refilado: true },
      t,
      SIN_FACTURA,
    );
    const esperado = t.adicional["Lateral"] + t.adicional["Perforacion"] + t.adicional["P02 (Invio)"] + t.adicional["UltraSonido"] + t.adicional["Refilado"];
    expect(conExtras.desglose.adicionales).toBeCloseTo(esperado, 6);
    expect(conExtras.desglose.adicionales).toBeGreaterThan(solo.desglose.adicionales);
    // El riñón no suma adicional: va por la tarifa de confeccion "Bs Riñon".
    expect(calcularItem({ ...base, perforacion: "Riñon" }, t, SIN_FACTURA).desglose.adicionales).toBe(0);
  });

  it("la bolsa exige largo", () => {
    expect(() => calcularItem({ ...base, categoria: "bolsa", largo: 0, unidadVenta: "Kg" }, t, SIN_FACTURA)).toThrow(/largo/);
  });

  it("la bobina de lamina es una sola capa: pesa la mitad que un tubo del mismo ancho", () => {
    // Bob Lamina 54/70 de Sigas: el ancho que se carga es el de la lamina, como en la OT.
    const tubo = calcularItem({ ...base, categoria: "bobina", tipo: "Tubo" }, t, SIN_FACTURA);
    const lamina = calcularItem({ ...base, categoria: "bobina", tipo: "Lamina" }, t, SIN_FACTURA);
    expect(lamina.kgPor1000m).toBeCloseTo(tubo.kgPor1000m / 2, 10);
    // Por kg el precio es el mismo; por unidad, la mitad de material.
    expect(lamina.desglose.material).toBeCloseTo(tubo.desglose.material / 2, 6);
  });

  it("la lamina cortada se cobra como en el Excel, con los kg del tubo, pero pesa lo real", () => {
    const bolsa: ItemEntrada = { ...base, categoria: "bolsa", ancho: 20, largo: 25 };
    const tubo = calcularItem({ ...bolsa, tipo: "Tubo" }, t, SIN_FACTURA);
    const lamina = calcularItem({ ...bolsa, tipo: "Lamina" }, t, SIN_FACTURA);
    expect(lamina.kgPor1000m).toBeCloseTo(tubo.kgPor1000m / 2, 10);
    for (const unidad of ["Unid", "Kg"] as const) {
      expect(precioVenta(lamina, unidad, "30 dias")).toBeCloseTo(precioVenta(tubo, unidad, "30 dias"), 6);
    }
  });

  it("abierta al medio salen dos bolsas por ancho: mismo kg por metro, el doble de bolsas", () => {
    // OT 09-045: Bs Tubo 22x12, abierta al medio.
    const entera = calcularItem(base, t, SIN_FACTURA);
    const medio = calcularItem({ ...base, abiertoMedio: true }, t, SIN_FACTURA);
    expect(medio.kgPor1000m).toBe(entera.kgPor1000m);
    expect(medio.unidPor1000m).toBe(entera.unidPor1000m * 2);
    expect(precioVenta(medio, "Unid", "30 dias")).toBeCloseTo(precioVenta(entera, "Unid", "30 dias") / 2, 6);
  });

  it("falla si falta la tarifa en lugar de devolver 0", () => {
    expect(() => calcularItem({ ...base, material: "XX" }, t, SIN_FACTURA)).toThrow(/XX/);
    expect(() => calcularItem({ ...base, confeccion: "Inexistente" }, t, SIN_FACTURA)).toThrow(
      PricingError,
    );
  });
});

describe("cantidad desde metros y polimero (presupuesto de Brina)", () => {
  const t = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1655);
  const brina = item({
    tipo: "Ab 1 Lado",
    ancho: 40,
    largo: 30,
    micrones: 60,
    colores: 1,
    caras: 1,
    confeccion: "Ab 1/Lado",
    adicional: "Lateral",
    rinon: true,
  });

  it("como el Excel: 1000 m de una 40x30 dan 3.333 bolsas (100000 / largo)", () => {
    const r = calcularItem(brina, t, SIN_FACTURA);
    expect(r.unidPor1000m).toBeCloseTo(3333.33, 1);
    expect(r.cantidadSugerida).toBe(3333);
  });

  it("los metros a producir escalan la cantidad, por unidad y por kg", () => {
    expect(calcularItem({ ...brina, metros: 1500 }, t, SIN_FACTURA).cantidadSugerida).toBe(5000);
    const kg = calcularItem({ ...brina, unidadVenta: "Kg", metros: 2000 }, t, SIN_FACTURA);
    expect(kg.cantidadSugerida).toBeCloseTo(Math.round(kg.kgPor1000m * 20) / 10, 6);
  });

  it("el polimero es (ancho + 3) x (largo + 3) x colores x caras x precio por cm2", () => {
    expect(t.polimeroCm2).toBeCloseTo(0.055 * 1.32 * 1655, 8);
    // Hoja Polimero del Excel: 28 x 28 cm2 x 1 color x 0,0726 USD x 1655 = 94.199,95
    expect(costoPolimero({ ...brina, polimero: { ancho: 25, largo: 25 } }, t)).toBeCloseTo(94199.95, 1);
    expect(calcularItem({ ...brina, polimero: { ancho: 25, largo: 25 } }, t, SIN_FACTURA).polimero).toBeCloseTo(94199.95, 1);
    // Dos colores en las dos caras: cuatro juegos de polimero.
    expect(costoPolimero({ colores: 2, caras: 2, polimero: { ancho: 25, largo: 25 } }, t)).toBeCloseTo(4 * 94199.95, 0);
  });

  it("sin impresion o sin medida del diseño no hay polimero", () => {
    expect(costoPolimero({ colores: 0, caras: 1, polimero: { ancho: 25, largo: 25 } }, t)).toBe(0);
    expect(costoPolimero({ colores: 1, caras: 1 }, t)).toBe(0);
    expect(costoPolimero({ colores: 1, caras: 1, polimero: { ancho: 0, largo: 25 } }, t)).toBe(0);
  });

  it("los parametros guardados antes del polimero toman el precio por defecto", () => {
    const viejos = { ...PARAMETROS_USD_DEFECTO, polimeroCm2: undefined };
    expect(tarifasDesdeUsd(viejos, 1655).polimeroCm2).toBeCloseTo(POLIMERO_CM2_DEFECTO.usd * 1.32 * 1655, 8);
  });
});
