import { describe, expect, it } from "vitest";
import { calcularOt } from "./calculo";
import { formatearMinutos, medidaTexto, pesoAproxPallet } from "./formato";
import { datosVacios, type OtDatos } from "./input";

/** Caso de referencia armado a mano con las formulas del Excel. */
function datosBase(): OtDatos {
  const d = datosVacios();
  d.extrusion.medida = 40;
  d.extrusion.micronaje = 35;
  d.extrusion.metros = 5000;
  d.extrusion.mtsPorBobina = 1000;
  d.extrusion.material = "B/D";
  d.extrusion.bobinaTipo = "Tubo";
  d.extrusion.pctLineal = 50;
  d.extrusion.pctMaster = 3;
  d.impresion.cilindro = 50;
  d.impresion.posturas = 1;
  d.impresion.colores = 2;
  d.impresion.caras = 1;
  d.confeccion.tipo = "Fondo";
  d.confeccion.pista = "Simple";
  d.embalaje.tipo = "Bolsa";
  return d;
}

describe("calcularOt", () => {
  it("reproduce el caso base del Excel", () => {
    const c = calcularOt(datosBase());
    expect(c.kgTotal).toBeCloseTo(128.8, 6);
    expect(c.totalBobinas).toBe(5);
    expect(c.kgLineal).toBeCloseTo(64.4, 6);
    expect(c.kgMaster).toBeCloseTo(3.864, 6);
    expect(c.kgMaterial).toBeCloseTo(60.536, 6);
    expect(c.kgPorBobina).toBeCloseTo(25.76, 6);
    expect(c.tiempoExtrusionMin).toBeCloseTo(220.8, 6);
    expect(c.tiempoMontadoMin).toBe(20);
    expect(c.tiempoImpresionMin).toBe(200);
    expect(c.tiempoImpresionTotalMin).toBe(220);
    expect(c.ancho).toBe(40);
    expect(c.largo).toBe(50);
    expect(c.bolsasAprox).toBe(10_000);
    expect(c.tiempoConfeccionMin).toBe(200);
    expect(c.kgPorPaqueteInd).toBeCloseTo(1.288, 6);
    expect(c.kgPorPaqueteEmbalaje).toBeCloseTo(1.288, 6);
    expect(c.totalPaquetesGde).toBeCloseTo(3.3333, 3);
    expect(c.kgPorPaqueteGde).toBeCloseTo(38.64, 6);
    expect(c.tiempoTotalMin).toBeCloseTo(640.8, 6);
    expect(formatearMinutos(c.tiempoTotalMin)).toBe("10:41 h");
  });

  it("con 2 posturas el largo se parte y las bolsas no se cuentan dos veces", () => {
    const d = datosBase();
    d.impresion.posturas = 2;
    const c = calcularOt(d);
    expect(c.largo).toBe(25);
    // El Excel daria 40000 por multiplicar de nuevo por posturas; se acordo la cuenta fisica.
    expect(c.bolsasAprox).toBe(20_000);
    expect(c.tiempoConfeccionMin).toBe(400);
  });

  it("'Continuo' (posturas null) cuenta como 1", () => {
    const d = datosBase();
    d.impresion.posturas = null;
    expect(calcularOt(d).largo).toBe(50);
  });

  it("la lamina pesa la mitad", () => {
    const d = datosBase();
    d.extrusion.bobinaTipo = "Lamina";
    expect(calcularOt(d).kgTotal).toBeCloseTo(64.4, 6);
  });

  it("abierta al medio: mitad de ancho y doble de bolsas", () => {
    const d = datosBase();
    d.confeccion.abierto = "Medio";
    const c = calcularOt(d);
    expect(c.factorMedio).toBe(2);
    expect(c.ancho).toBe(20);
    expect(c.bolsasAprox).toBe(20_000);
    // El tiempo de confeccion no cambia: se cortan los mismos metros.
    expect(c.tiempoConfeccionMin).toBe(200);
  });

  it("pista doble: mitad de tiempo de confeccion", () => {
    const d = datosBase();
    d.confeccion.pista = "Doble";
    expect(calcularOt(d).tiempoConfeccionMin).toBe(100);
  });

  it("sin confeccion no hay largo ni bolsas y nada da NaN", () => {
    const d = datosBase();
    d.confeccion.tipo = "Sin Confeccion";
    const c = calcularOt(d);
    expect(c.largo).toBeNull();
    expect(c.bolsasAprox).toBe(0);
    expect(c.tiempoConfeccionMin).toBe(0);
    expect(c.kgPorPaqueteInd).toBe(0);
    expect(c.totalPaquetesGde).toBe(0);
    expect(c.kgPorPaqueteGde).toBe(0);
    expect(c.tiempoTotalMin).toBeCloseTo(220.8 + 220, 6);
    for (const v of Object.values(c)) if (typeof v === "number") expect(Number.isNaN(v)).toBe(false);
  });

  it("con metros 0 todo da 0", () => {
    const d = datosBase();
    d.extrusion.metros = 0;
    const c = calcularOt(d);
    expect(c.kgTotal).toBe(0);
    expect(c.totalBobinas).toBe(0);
    expect(c.bolsasAprox).toBe(0);
    expect(c.tiempoTotalMin).toBe(20); // solo el montaje de los 2 colores
  });

  it("sin material definido el coeficiente es 0", () => {
    const d = datosBase();
    d.extrusion.material = null;
    expect(calcularOt(d).kgTotal).toBe(0);
  });

  it("P/P usa el coeficiente de la OT (0.0196), no el del cotizador", () => {
    const d = datosBase();
    d.extrusion.material = "P/P";
    expect(calcularOt(d).kgTotal).toBeCloseTo(137.2, 6);
  });

  it("embalaje en bobina usa el kg por bobina", () => {
    const d = datosBase();
    d.embalaje.tipo = "Bob";
    const c = calcularOt(d);
    expect(c.kgPorPaqueteEmbalaje).toBeCloseTo(25.76, 6);
    expect(medidaTexto(d, c)).toBe("40 cm (bobina)");
    expect(pesoAproxPallet(d, c, 2)).toBeCloseTo(51.52, 6);
  });

  it("sin metros por bobina no hay bobinas ni kg por bobina", () => {
    const d = datosBase();
    d.extrusion.mtsPorBobina = null;
    const c = calcularOt(d);
    expect(c.totalBobinas).toBe(0);
    expect(c.kgPorBobina).toBe(0);
  });
});

describe("formato", () => {
  it("formatea minutos", () => {
    expect(formatearMinutos(0)).toBe("—");
    expect(formatearMinutos(59.6)).toBe("1:00 h");
    expect(formatearMinutos(125)).toBe("2:05 h");
  });

  it("medida y peso del pallet para bolsas", () => {
    const d = datosBase();
    const c = calcularOt(d);
    expect(medidaTexto(d, c)).toBe("40 x 50");
    expect(pesoAproxPallet(d, c, 3000)).toBeCloseTo(38.64, 6);
  });
});
