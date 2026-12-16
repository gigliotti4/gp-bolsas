import { describe, expect, it } from "vitest";
import type { ItemEntrada } from "@/lib/pricing/types";
import { calcularOt } from "./calculo";
import { otDesdeNotaVenta, otDesdePresupuesto, otVacia, type OrigenPresupuesto } from "./desde-presupuesto";
import { ordenSchema } from "./input";

const HOY = new Date("2026-12-07T15:00:00Z");

function origen(entrada: Partial<ItemEntrada>, extra: Partial<OrigenPresupuesto> = {}): OrigenPresupuesto {
  return {
    presupuestoId: 3,
    presupuestoItemId: 12,
    clienteId: 7,
    descripcion: "Bolsa farmacia",
    codigoInterno: "FAR-01",
    cantidad: 10_000,
    entrada: {
      unidadVenta: "Unid",
      ancho: 15,
      largo: 25,
      fuelle: 3,
      micrones: 20,
      material: "B/D",
      masterPct: 0.05,
      colorMaster: "Bco",
      colores: 1,
      caras: 1,
      confeccion: "Bs C/Fuelle",
      adicional: "Camiseta",
      extra: 0,
      margen: 0.15,
      ...entrada,
    },
    resultado: { kgPor1000m: 5.52, unidPor1000m: 4000 },
    ...extra,
  };
}

describe("otDesdePresupuesto", () => {
  it("precarga el caso Farmacia", () => {
    const ot = otDesdePresupuesto(origen({}), HOY);
    expect(ot.clienteId).toBe(7);
    expect(ot.presupuestoId).toBe(3);
    expect(ot.presupuestoItemId).toBe(12);
    expect(ot.trabajo).toBe("Bolsa farmacia");
    expect(ot.codigoInterno).toBe("FAR-01");
    expect(ot.fechaEntrega).toBe("2026-12-22");
    const d = ot.datos;
    expect(d.descripcionMaterial).toBe("B/D 20 mic Bco");
    expect(d.extrusion.medida).toBe(15);
    expect(d.extrusion.micronaje).toBe(20);
    expect(d.extrusion.material).toBe("B/D");
    expect(d.extrusion.pctMaster).toBe(5);
    expect(d.extrusion.color).toBe("Blanco");
    expect(d.extrusion.bobinaTipo).toBe("3");
    expect(d.extrusion.metros).toBe(2500); // 10000 bolsas x 25 cm
    expect(d.impresion.colores).toBe(1);
    expect(d.impresion.cilindro).toBe(25);
    expect(d.impresion.posturas).toBe(1);
    expect(d.impresion.postura).toBeNull();
    expect(d.confeccion.tipo).toBe("Camiseta");
    expect(d.confeccion.troquelado).toBe("Si");
    expect(d.embalaje.tipo).toBe("Bolsa");
    // Lo que sale pasa la validacion y se puede calcular.
    expect(ordenSchema.safeParse(ot).success).toBe(true);
    expect(calcularOt(d).bolsasAprox).toBe(10_000);
  });

  it("venta por kg: metros desde los kg cada 1000 m", () => {
    const ot = otDesdePresupuesto(origen({ unidadVenta: "Kg" }, { cantidad: 55.2 }), HOY);
    expect(ot.datos.extrusion.metros).toBeCloseTo(10_000, 6);
  });

  it("sin cantidad los metros quedan en 0", () => {
    expect(otDesdePresupuesto(origen({}, { cantidad: null }), HOY).datos.extrusion.metros).toBe(0);
  });

  it("reciclados van a B/D Rec y abierto al medio se respeta", () => {
    const ot = otDesdePresupuesto(origen({ material: "Rec. Color", confeccion: "Ab/Medio", adicional: "", colorMaster: "Color" }), HOY);
    expect(ot.datos.extrusion.material).toBe("B/D Rec");
    expect(ot.datos.extrusion.color).toBe("Color");
    expect(ot.datos.confeccion.abierto).toBe("Medio");
    expect(ot.datos.confeccion.tipo).toBe("Fondo");
  });

  it("sin impresion marca la postura; bobina no lleva confeccion", () => {
    const ot = otDesdePresupuesto(origen({ colores: 0, confeccion: "Bobina", adicional: "" }), HOY);
    expect(ot.datos.impresion.postura).toBe("Sin Impresión");
    expect(ot.datos.confeccion.tipo).toBe("Sin Confeccion");
    expect(ot.datos.embalaje.tipo).toBe("Bob");
  });

  it("bobina lamina sin largo, por bobina: sin cilindro, metros por bobina y sin confeccion", () => {
    const ot = otDesdePresupuesto(
      origen(
        { categoria: "bobina", tipo: "Lamina", largo: 0, metrosBobina: 500, unidadVenta: "Unid", colores: 0, confeccion: "Bobina", adicional: "" },
        { cantidad: 20 },
      ),
      HOY,
    );
    expect(ot.datos.extrusion.bobinaTipo).toBe("Lamina");
    expect(ot.datos.extrusion.mtsPorBobina).toBe(500);
    expect(ot.datos.extrusion.metros).toBe(10_000);
    expect(ot.datos.impresion.cilindro).toBeNull();
    expect(ot.datos.confeccion.tipo).toBe("Sin Confeccion");
    expect(ot.datos.embalaje.tipo).toBe("Bob");
    expect(ordenSchema.safeParse(ot).success).toBe(true);
  });

  it("bobina vieja con Tubo de adicional ya no pasa como Fondo", () => {
    const ot = otDesdePresupuesto(origen({ confeccion: "Bobina", adicional: "Tubo", unidadVenta: "Kg", fuelle: undefined }), HOY);
    expect(ot.datos.confeccion.tipo).toBe("Sin Confeccion");
    expect(ot.datos.extrusion.bobinaTipo).toBe("Tubo");
  });

  it("bolsa con fondo y riñón, abierta 1 lado por el tipo", () => {
    const ot = otDesdePresupuesto(origen({ categoria: "bolsa", tipo: "Tubo", confeccion: "Bs Riñon", adicional: "Fondo", rinon: true }), HOY);
    expect(ot.datos.confeccion.tipo).toBe("Fondo");
    expect(ot.datos.confeccion.perforacion).toBe("Riñon");
    const ab = otDesdePresupuesto(origen({ categoria: "bolsa", tipo: "Ab 1 Lado", confeccion: "Ab 1/Lado", adicional: "Lateral" }), HOY);
    expect(ab.datos.confeccion.abierto).toBe("1/Lado");
    expect(ab.datos.extrusion.bobinaTipo).toBe("Ab 1/Lado");
  });

  it("extras de confeccion del item pasan a la OT (Extender 12-032)", () => {
    const ot = otDesdePresupuesto(
      origen({
        categoria: "bolsa",
        tipo: "Ab 1 Lado",
        confeccion: "Ab 1/Lado",
        adicional: "Lateral",
        perforacion: "Percha",
        pega: "Inviolable",
        ultrasonido: true,
        refilado: true,
        solapa: true,
      }),
      HOY,
    );
    expect(ot.datos.confeccion).toMatchObject({
      tipo: "Lateral",
      abierto: "1/Lado",
      perforacion: "Percha",
      adhesivo: "Inviolable",
      ultrasonido: "Si",
      refilado: "4 Cm",
    });
    expect(ot.datos.observaciones).toBe("Con solapa");
  });

  it("adicionales de pegado, ultrasonido y perforacion", () => {
    const ot = otDesdePresupuesto(origen({ confeccion: "Bs Riñon", adicional: "UP-P02", colores: 6 }), HOY);
    expect(ot.datos.confeccion.perforacion).toBe("Riñon");
    expect(ot.datos.confeccion.adhesivo).toBe("Inviolable");
    expect(ot.datos.confeccion.ultrasonido).toBe("Si");
    expect(ot.datos.impresion.colores).toBe(6);
  });

  it("descripcion vacia arma una por medida", () => {
    const ot = otDesdePresupuesto(origen({}, { descripcion: "  " }), HOY);
    expect(ot.trabajo).toBe("15x25 20 mic");
  });
});

describe("ordenSchema", () => {
  it("una OT vacia no pasa (falta cliente, trabajo y medidas)", () => {
    const r = ordenSchema.safeParse(otVacia(HOY));
    expect(r.success).toBe(false);
  });

  it("exige cilindro cuando hay confeccion", () => {
    const ot = otDesdePresupuesto(origen({}), HOY);
    ot.datos.impresion.cilindro = null;
    const r = ordenSchema.safeParse(ot);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0]?.path).toEqual(["datos", "impresion", "cilindro"]);
  });

  it("bolsa sin imprimir: sin cilindro, el largo va a confeccion y la OT es valida", () => {
    const ot = otDesdePresupuesto(origen({ colores: 0, largo: 15, ancho: 10, micrones: 100, confeccion: "Bs Tubo", adicional: "Fondo" }), HOY);
    expect(ot.datos.impresion.cilindro).toBeNull();
    expect(ot.datos.confeccion.largo).toBe(15);
    expect(ordenSchema.safeParse(ot).success).toBe(true);
  });

  it("sin confeccion el cilindro puede faltar", () => {
    const ot = otDesdePresupuesto(origen({}), HOY);
    ot.datos.impresion.cilindro = null;
    ot.datos.confeccion.tipo = "Sin Confeccion";
    expect(ordenSchema.safeParse(ot).success).toBe(true);
  });

  it("sin master el film es cristal, o natural si es A/D", () => {
    expect(otDesdePresupuesto(origen({ colorMaster: "", material: "B/D" }), HOY).datos.extrusion.color).toBe("Cristal");
    expect(otDesdePresupuesto(origen({ colorMaster: "", material: "A/D" }), HOY).datos.extrusion.color).toBe("Natural");
    expect(otDesdePresupuesto(origen({ colorMaster: "", material: "Rec Tuti" }), HOY).datos.extrusion.color).toBe("Cristal");
  });

  it("los metros salen enteros cuando se vende por kg (VICKY: 35 kg)", () => {
    const ot = otDesdePresupuesto(origen({ unidadVenta: "Kg" }, { cantidad: 35, resultado: { kgPor1000m: 32.2, unidPor1000m: 0 } }), HOY);
    expect(ot.datos.extrusion.metros).toBe(1087);
  });

  it("fondo sin soldar pasa como su propia confeccion", () => {
    expect(otDesdePresupuesto(origen({ adicional: "Fondo S/Soldar" }), HOY).datos.confeccion.tipo).toBe("Fondo Sin Soldar");
  });

  it("abierta al medio: la mitad de metros, abierto Medio y las bolsas pedidas en la OT", () => {
    const ot = otDesdePresupuesto(
      origen({ abiertoMedio: true, ancho: 22, largo: 12, colores: 0, fuelle: undefined, confeccion: "Bs Tubo", adicional: "Lateral" }, { cantidad: 10_000 }),
      HOY,
    );
    expect(ot.datos.confeccion.abierto).toBe("Medio");
    expect(ot.datos.extrusion.medida).toBe(22);
    expect(ot.datos.extrusion.metros).toBe(600); // 10000 bolsas x 12 cm / 2 por ancho
    expect(ordenSchema.safeParse(ot).success).toBe(true);
    expect(calcularOt(ot.datos).bolsasAprox).toBe(10_000);
  });
});

describe("otDesdeNotaVenta", () => {
  const renglon = { cantidad: 12_000, unidad: "Unid" as const, codigo: "205-Farmacia-01", descripcion: "Bolsa farmacia" };

  it("usa la cantidad y el codigo de la nota de venta", () => {
    const r = otDesdeNotaVenta(origen({}), renglon, HOY);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.orden.codigoInterno).toBe("205-Farmacia-01");
    expect(r.orden.datos.extrusion.metros).toBe(3000); // 12000 bolsas x 25 cm
    expect(r.orden.presupuestoItemId).toBe(12);
  });

  it("si la nota esta en otra unidad, usa la cantidad del presupuesto", () => {
    const r = otDesdeNotaVenta(origen({}), { ...renglon, unidad: "Kg", cantidad: 50 }, HOY);
    expect(r.ok && r.orden.datos.extrusion.metros).toBe(2500);
  });

  it("sin descripcion en el item toma la del renglon", () => {
    const r = otDesdeNotaVenta(origen({}, { descripcion: null }), renglon, HOY);
    expect(r.ok && r.orden.trabajo).toBe("Bolsa farmacia");
  });

  it("si la precarga no alcanza para una OT valida, devuelve el motivo", () => {
    // Fondo sin imprimir ni largo de confeccion: falta el cilindro o el largo.
    const r = otDesdeNotaVenta(origen({ largo: 0, colores: 0, adicional: "Fondo", confeccion: "" }), renglon, HOY);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/cilindro|largo/i);
  });
});
