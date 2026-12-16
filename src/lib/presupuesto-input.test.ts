import { describe, expect, it } from "vitest";
import { calcularPresupuesto, polimeroAPagar, presupuestoSchema, totalItems, type PresupuestoPayload } from "./presupuesto-input";
import { PARAMETROS_USD_DEFECTO, tarifasDesdeUsd } from "./pricing/tarifas";

const tarifas = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1630);

const itemFarmacia = {
  descripcion: "Camiseta farmacia",
  codigoInterno: "FAR-001",
  cantidad: 10000,
  entrada: {
    categoria: "bolsa" as const,
    unidadVenta: "Unid" as const,
    ancho: 15,
    largo: 25,
    fuelle: 3,
    micrones: 20,
    material: "B/D",
    masterPct: 0.07,
    colorMaster: "Bco",
    colores: 1,
    caras: 1,
    confeccion: "Bs C/Fuelle",
    adicional: "Camiseta",
    extra: 0,
    margen: 0.15,
  },
};

const base: PresupuestoPayload = {
  clienteId: 1,
  condicion: "30 dias",
  conFactura: false,
  validezDias: 7,
  notas: "",
  parametrosId: 1,
  dolar: 1630,
  cobraPolimero: false,
  items: [itemFarmacia],
};

describe("calcularPresupuesto", () => {
  it("reproduce el precio del Excel (Farmacia $33,35) y suma cantidad x precio", () => {
    const r = calcularPresupuesto(base, tarifas);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // El precio que se cobra va a centavos, como en la nota de venta y la factura.
    expect(r.items[0].precio).toBe(33.35);
    expect(r.items[0].resultado.precioUnidad["30 dias"]).toBeCloseTo(33.35067255728209, 6);
    expect(r.total).toBe(333500);
  });

  it("el total es la suma de los renglones redondeados (Brina: 3.333 x 184,72)", () => {
    expect(totalItems([{ cantidad: 3333, precio: 184.72 }])).toBe(615671.76);
    expect(totalItems([{ cantidad: 2.5, precio: 0.333 }, { cantidad: null, precio: 10 }])).toBe(0.83);
  });

  it("el polimero se suma aparte solo si se cobra (Total completo)", () => {
    const conDiseno = { ...itemFarmacia, entrada: { ...itemFarmacia.entrada, polimero: { ancho: 25, largo: 25 } } };
    const sinCobro = calcularPresupuesto({ ...base, items: [conDiseno] }, tarifas);
    const conCobro = calcularPresupuesto({ ...base, cobraPolimero: true, items: [conDiseno] }, tarifas);
    expect(sinCobro.ok && sinCobro.polimero).toBe(0);
    expect(conCobro.ok).toBe(true);
    if (!conCobro.ok || !sinCobro.ok) return;
    expect(conCobro.polimero).toBeCloseTo(28 * 28 * 0.055 * 1.32 * 1630, 2);
    expect(conCobro.total).toBeCloseTo(sinCobro.total, 6);
    expect(conCobro.totalCompleto).toBeCloseTo(conCobro.total + conCobro.polimero, 6);
    expect(polimeroAPagar(conCobro.items, false)).toBe(0);
  });

  it("items sin cantidad no suman al total", () => {
    const r = calcularPresupuesto({ ...base, items: [{ ...itemFarmacia, cantidad: null }] }, tarifas);
    expect(r.ok && r.total).toBe(0);
  });

  it("informa que item falla y por que", () => {
    const malo = { ...itemFarmacia, entrada: { ...itemFarmacia.entrada, material: "XX" } };
    const r = calcularPresupuesto({ ...base, items: [itemFarmacia, malo] }, tarifas);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errores).toHaveLength(1);
    expect(r.errores[0].item).toBe(1);
    expect(r.errores[0].mensaje).toMatch(/XX/);
  });
});

describe("presupuestoSchema", () => {
  it("acepta un presupuesto valido", () => {
    expect(presupuestoSchema.safeParse(base).success).toBe(true);
  });

  it("rechaza sin items, con medidas invalidas y condicion desconocida", () => {
    expect(presupuestoSchema.safeParse({ ...base, items: [] }).success).toBe(false);
    const sinAncho = { ...itemFarmacia, entrada: { ...itemFarmacia.entrada, ancho: 0 } };
    expect(presupuestoSchema.safeParse({ ...base, items: [sinAncho] }).success).toBe(false);
    expect(presupuestoSchema.safeParse({ ...base, condicion: "gratis" }).success).toBe(false);
  });
});

describe("bolsa y bobina", () => {
  const conEntrada = (cambios: object) => ({ ...base, items: [{ ...itemFarmacia, entrada: { ...itemFarmacia.entrada, ...cambios } }] });
  const mensajes = (cambios: object) => {
    const r = presupuestoSchema.safeParse(conEntrada(cambios));
    return r.success ? [] : r.error.issues.map((i) => i.message);
  };

  it("sin categoria es bolsa (items viejos)", () => {
    const vieja: Record<string, unknown> = { ...itemFarmacia.entrada };
    delete vieja.categoria;
    const r = presupuestoSchema.safeParse({ ...base, items: [{ ...itemFarmacia, entrada: vieja }] });
    expect(r.success && r.data.items[0].entrada.categoria).toBe("bolsa");
  });

  it("la bolsa exige largo", () => {
    expect(mensajes({ categoria: "bolsa", largo: 0 })).toContain("Ingresá el largo.");
  });

  it("la bobina no exige largo; por unidad pide los metros", () => {
    expect(mensajes({ categoria: "bobina", tipo: "Lamina", largo: 0, unidadVenta: "Kg", confeccion: "Bobina", adicional: "" })).toEqual([]);
    expect(mensajes({ categoria: "bobina", largo: 0, unidadVenta: "Unid" })).toContain(
      "Para vender la bobina por unidad cargá los metros por bobina.",
    );
    expect(mensajes({ categoria: "bobina", largo: 0, unidadVenta: "Unid", metrosBobina: 500 })).toEqual([]);
  });

  it("calcula una bobina por kilo y por bobina", () => {
    const kg = calcularPresupuesto(presupuestoSchema.parse(conEntrada({ categoria: "bobina", largo: 0, unidadVenta: "Kg", confeccion: "Bobina" })), tarifas);
    expect(kg.ok && kg.items[0].precio).toBeGreaterThan(0);
    const porBobina = calcularPresupuesto(
      presupuestoSchema.parse(conEntrada({ categoria: "bobina", largo: 0, unidadVenta: "Unid", metrosBobina: 1000, confeccion: "Bobina" })),
      tarifas,
    );
    expect(porBobina.ok && porBobina.items[0].resultado.unidPor1000m).toBe(1);
  });
});

describe("mensajes de validacion", () => {
  it("campos vacios dan un mensaje claro en espanol (no 'NaN')", () => {
    const vacio = { ...itemFarmacia, entrada: { ...itemFarmacia.entrada, ancho: NaN } };
    const r = presupuestoSchema.safeParse({ ...base, items: [vacio] });
    expect(r.success).toBe(false);
    if (r.success) return;
    expect(r.error.issues[0].message).toBe("Ingresá el ancho.");
  });
});

describe("cantidad del item", () => {
  it("tiene tope y por unidad va sin decimales", () => {
    const con = (cantidad: number) => presupuestoSchema.safeParse({ ...base, items: [{ ...itemFarmacia, cantidad }] }).success;
    expect(con(10000)).toBe(true);
    expect(con(3.333)).toBe(false);
    expect(con(1e300)).toBe(false);
    const porKg = { ...itemFarmacia, cantidad: 52.5, entrada: { ...itemFarmacia.entrada, unidadVenta: "Kg" as const } };
    expect(presupuestoSchema.safeParse({ ...base, items: [porKg] }).success).toBe(true);
  });
});
