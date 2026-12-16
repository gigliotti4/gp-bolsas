import { describe, expect, it } from "vitest";
import { calcularOt } from "./calculo";
import {
  accionesDisponibles,
  accionesSegunOt,
  anexarObservacion,
  aplicarAccion,
  cierreSchemaParaSector,
  diferenciaEtapas,
  estadoOtDerivado,
  estaHabilitada,
  etapaActual,
  etapasNuevas,
  lineaObservacion,
  minutosTotales,
  resumenAvance,
  sectorParaProduccion,
  sectorQueBloquea,
  sectoresRequeridos,
  tiempoEstimadoMin,
  tramoLargo,
  transicionesOtAdmin,
  type EtapaMinima,
} from "./etapas";
import { datosVacios, type OtDatos } from "./input";

const T0 = new Date("2026-12-07T15:00:00Z");
const min = (n: number) => new Date(T0.getTime() + n * 60_000);

function datos(cambios: { colores?: number; confeccion?: OtDatos["confeccion"]["tipo"] } = {}): OtDatos {
  const d = datosVacios();
  d.impresion.colores = cambios.colores ?? 2;
  d.confeccion.tipo = cambios.confeccion ?? "Fondo";
  return d;
}

function etapa(parcial: Partial<EtapaMinima> & Pick<EtapaMinima, "sector" | "orden">): EtapaMinima {
  return {
    id: parcial.orden,
    estado: "pendiente",
    iniciadaEn: null,
    ultimoInicioEn: null,
    minutosTrabajados: 0,
    terminadaEn: null,
    ...parcial,
  };
}

const tres = (estados: EtapaMinima["estado"][]) =>
  (["extrusion", "impresion", "confeccion"] as const).map((sector, i) => etapa({ sector, orden: i + 1, estado: estados[i] }));

describe("sectoresRequeridos", () => {
  it("con impresion y confeccion lleva las tres etapas en orden", () => {
    expect(sectoresRequeridos(datos())).toEqual(["extrusion", "impresion", "confeccion"]);
  });
  it("sin colores saltea impresion", () => {
    expect(sectoresRequeridos(datos({ colores: 0 }))).toEqual(["extrusion", "confeccion"]);
  });
  it("sin confeccion saltea confeccion", () => {
    expect(sectoresRequeridos(datos({ confeccion: "Sin Confeccion" }))).toEqual(["extrusion", "impresion"]);
  });
  it("una bobina lisa es solo extrusion", () => {
    expect(sectoresRequeridos(datos({ colores: 0, confeccion: "Sin Confeccion" }))).toEqual(["extrusion"]);
  });
  it("etapasNuevas usa la posicion fija del sector, aunque falte alguno", () => {
    expect(etapasNuevas(datos({ colores: 0 }))).toEqual([
      { sector: "extrusion", orden: 1 },
      { sector: "confeccion", orden: 3 },
    ]);
  });
  it("si se agrega impresion despues, confeccion espera a impresion", () => {
    // Paso a produccion sin colores; se edita y se le ponen colores con extrusion terminada.
    const iniciales = etapasNuevas(datos({ colores: 0 }));
    const dif = diferenciaEtapas(
      iniciales.map((e) => ({ sector: e.sector, estado: e.sector === "extrusion" ? ("terminada" as const) : ("pendiente" as const) })),
      datos(),
    );
    const todas = [...iniciales, ...dif.crear].map((e) =>
      etapa({ ...e, estado: e.sector === "extrusion" ? "terminada" : "pendiente" }),
    );
    const de = (s: string) => todas.find((e) => e.sector === s)!;
    expect(estaHabilitada(de("impresion"), todas)).toBe(true);
    expect(estaHabilitada(de("confeccion"), todas)).toBe(false);
    expect(sectorQueBloquea(de("confeccion"), todas)).toBe("impresion");
  });
});

describe("diferenciaEtapas", () => {
  it("agrega impresion si se suben los colores", () => {
    const r = diferenciaEtapas(
      [
        { sector: "extrusion", estado: "en_curso" },
        { sector: "confeccion", estado: "pendiente" },
      ],
      datos(),
    );
    expect(r.crear).toEqual([{ sector: "impresion", orden: 2 }]);
    expect(r.borrar).toEqual([]);
    expect(r.avisos).toEqual([]);
  });
  it("borra una etapa pendiente que ya no corresponde, pero no una iniciada", () => {
    const r = diferenciaEtapas(
      [
        { sector: "extrusion", estado: "terminada" },
        { sector: "impresion", estado: "en_curso" },
        { sector: "confeccion", estado: "pendiente" },
      ],
      datos({ colores: 0, confeccion: "Sin Confeccion" }),
    );
    expect(r.borrar).toEqual(["confeccion"]);
    expect(r.avisos).toHaveLength(1);
    expect(r.avisos[0]).toContain("Impresión");
  });
});

describe("habilitacion y avance", () => {
  it("la primera etapa siempre esta habilitada; las demas esperan a la anterior", () => {
    const t = tres(["pendiente", "pendiente", "pendiente"]);
    expect(estaHabilitada(t[0], t)).toBe(true);
    expect(estaHabilitada(t[1], t)).toBe(false);
    expect(sectorQueBloquea(t[2], t)).toBe("extrusion");
    const t2 = tres(["terminada", "pendiente", "pendiente"]);
    expect(estaHabilitada(t2[1], t2)).toBe(true);
    expect(estaHabilitada(t2[2], t2)).toBe(false);
  });
  it("etapaActual, resumenAvance y estadoOtDerivado", () => {
    const t = tres(["terminada", "en_curso", "pendiente"]);
    expect(etapaActual(t)?.sector).toBe("impresion");
    expect(resumenAvance(t)).toBe("Impresión · en curso");
    expect(estadoOtDerivado(t)).toBe("en_produccion");
    const fin = tres(["terminada", "terminada", "terminada"]);
    expect(etapaActual(fin)).toBeNull();
    expect(resumenAvance(fin)).toBe("Producción terminada");
    expect(estadoOtDerivado(fin)).toBe("terminada");
    expect(resumenAvance([])).toBe("Sin etapas");
  });
});

describe("accionesDisponibles", () => {
  it("segun estado y rol", () => {
    expect(accionesDisponibles({ estado: "pendiente" }, { habilitada: true, esAdmin: false })).toEqual(["iniciar"]);
    expect(accionesDisponibles({ estado: "pendiente" }, { habilitada: false, esAdmin: false })).toEqual([]);
    expect(accionesDisponibles({ estado: "pendiente" }, { habilitada: false, esAdmin: true })).toEqual(["iniciar"]);
    expect(accionesDisponibles({ estado: "en_curso" }, { habilitada: true, esAdmin: false })).toEqual(["pausar", "terminar"]);
    expect(accionesDisponibles({ estado: "pausada" }, { habilitada: true, esAdmin: false })).toEqual(["reanudar", "terminar"]);
    expect(accionesDisponibles({ estado: "terminada" }, { habilitada: true, esAdmin: false })).toEqual([]);
    expect(accionesDisponibles({ estado: "terminada" }, { habilitada: true, esAdmin: true })).toEqual(["reabrir"]);
  });
});

describe("aplicarAccion", () => {
  const base = etapa({ sector: "extrusion", orden: 1 });
  const cierre = { producido: 120, unidad: "kg" as const, merma: 3, observaciones: "" };

  it("iniciar, pausar y terminar acumulan los minutos", () => {
    const r1 = aplicarAccion(base, "iniciar", T0);
    expect(r1.ok && r1.cambios).toMatchObject({ estado: "en_curso", iniciadaEn: T0, ultimoInicioEn: T0 });
    const enCurso = { ...base, estado: "en_curso" as const, iniciadaEn: T0, ultimoInicioEn: T0 };
    const r2 = aplicarAccion(enCurso, "pausar", min(25));
    expect(r2.ok && r2.cambios).toMatchObject({ estado: "pausada", minutosTrabajados: 25, ultimoInicioEn: null });
    const pausada = { ...enCurso, estado: "pausada" as const, minutosTrabajados: 25, ultimoInicioEn: null };
    const r3 = aplicarAccion(pausada, "reanudar", min(40));
    expect(r3.ok && r3.cambios).toMatchObject({ estado: "en_curso", ultimoInicioEn: min(40) });
    const otraVez = { ...pausada, estado: "en_curso" as const, ultimoInicioEn: min(40) };
    expect(minutosTotales(otraVez, min(50))).toBe(35);
    const r4 = aplicarAccion(otraVez, "terminar", min(50), cierre);
    expect(r4.ok && r4.cambios).toMatchObject({
      estado: "terminada",
      minutosTrabajados: 35,
      terminadaEn: min(50),
      producido: 120,
      unidadProducido: "kg",
      merma: 3,
    });
  });

  it("terminar sin cierre o desde pendiente falla", () => {
    expect(aplicarAccion({ ...base, estado: "en_curso" }, "terminar", T0)).toMatchObject({ ok: false });
    expect(aplicarAccion(base, "terminar", T0, cierre)).toMatchObject({ ok: false });
  });

  it("reabrir solo desde terminada y queda pausada conservando lo cargado", () => {
    expect(aplicarAccion(base, "reabrir", T0)).toMatchObject({ ok: false });
    const r = aplicarAccion({ ...base, estado: "terminada", terminadaEn: T0, minutosTrabajados: 35 }, "reabrir", min(60));
    expect(r.ok && r.cambios).toEqual({ estado: "pausada", terminadaEn: null, ultimoInicioEn: null });
  });

  it("terminar anexa la observacion con hora", () => {
    const r = aplicarAccion({ ...base, estado: "en_curso", ultimoInicioEn: T0, observaciones: "previa" }, "terminar", min(5), {
      ...cierre,
      observaciones: "se cortó el film",
    });
    expect(r.ok && r.cambios.observaciones).toMatch(/^previa\n\d\d\/\d\d \d\d:\d\d — se cortó el film$/);
  });
});

describe("anexarObservacion", () => {
  it("no agrega nada si el texto esta vacio", () => {
    expect(anexarObservacion("algo", "   ", T0)).toBe("algo");
    expect(anexarObservacion(null, "", T0)).toBeNull();
  });
});

describe("cierreSchemaParaSector", () => {
  it("rechaza metros en extrusion y acepta kg", () => {
    const s = cierreSchemaParaSector("extrusion");
    expect(s.safeParse({ producido: 10, unidad: "m", merma: 0, observaciones: "" }).success).toBe(false);
    expect(s.safeParse({ producido: 10, unidad: "kg", merma: 0, observaciones: "" }).success).toBe(true);
    expect(cierreSchemaParaSector("impresion").safeParse({ producido: 10, unidad: "m", merma: 0, observaciones: "" }).success).toBe(true);
  });
});

describe("tiempoEstimadoMin y transicionesOtAdmin", () => {
  it("toma el tiempo del sector del calculo", () => {
    const d = datos();
    d.extrusion.medida = 40;
    d.extrusion.micronaje = 50;
    d.extrusion.metros = 1000;
    d.impresion.cilindro = 50;
    const c = calcularOt(d);
    expect(tiempoEstimadoMin("extrusion", c)).toBe(c.tiempoExtrusionMin);
    expect(tiempoEstimadoMin("impresion", c)).toBe(c.tiempoImpresionTotalMin);
    expect(tiempoEstimadoMin("confeccion", c)).toBe(c.tiempoConfeccionMin);
  });
  it("transiciones de la OT para el admin", () => {
    const enCurso = [{ estado: "terminada" as const }, { estado: "en_curso" as const }];
    expect(transicionesOtAdmin("pendiente", [])).toEqual(["cancelada"]);
    expect(transicionesOtAdmin("en_produccion", enCurso)).toEqual(["cancelada"]);
    expect(transicionesOtAdmin("cancelada", [])).toEqual(["pendiente"]);
    expect(transicionesOtAdmin("cancelada", enCurso)).toEqual(["en_produccion"]);
  });
  it("nunca deja la OT en produccion con todas las etapas terminadas", () => {
    const completas = [{ estado: "terminada" as const }, { estado: "terminada" as const }];
    // Terminada con etapas: se reabre reabriendo una etapa, no con el boton de estado.
    expect(transicionesOtAdmin("terminada", completas)).toEqual([]);
    // Terminada sin etapas (importada): vuelve a pendiente para pasarla a produccion.
    expect(transicionesOtAdmin("terminada", [])).toEqual(["pendiente"]);
    // Cancelada con todo terminado vuelve a terminada.
    expect(transicionesOtAdmin("cancelada", completas)).toEqual(["terminada"]);
    // Si quedo trabada en produccion con todo terminado, se puede cerrar.
    expect(transicionesOtAdmin("en_produccion", completas)).toEqual(["terminada", "cancelada"]);
  });
  it("las acciones de las etapas dependen del estado de la OT", () => {
    const todas = ["iniciar", "pausar", "terminar", "reabrir"] as const;
    expect(accionesSegunOt("en_produccion", [...todas])).toEqual([...todas]);
    expect(accionesSegunOt("terminada", [...todas])).toEqual(["reabrir"]);
    // Reabrir no revive una OT cancelada.
    expect(accionesSegunOt("cancelada", [...todas])).toEqual([]);
    expect(accionesSegunOt("pendiente", [...todas])).toEqual([]);
  });
  it("lineaObservacion: con hora, y nada si esta vacia", () => {
    expect(lineaObservacion("  ", T0)).toBeNull();
    expect(lineaObservacion(" corte ", T0)).toBe("07/12 12:00 — corte");
  });
});

describe("sectorParaProduccion", () => {
  it("la tablet usa su sector; quien supervisa elige por parametro", () => {
    expect(sectorParaProduccion({ sector: "impresion", supervisa: false }, "extrusion")).toBe("impresion");
    expect(sectorParaProduccion({ sector: "impresion", supervisa: true }, "extrusion")).toBe("impresion");
    expect(sectorParaProduccion({ sector: null, supervisa: false }, "extrusion")).toBeNull();
    expect(sectorParaProduccion({ sector: null, supervisa: true }, "confeccion")).toBe("confeccion");
    expect(sectorParaProduccion({ sector: null, supervisa: true }, "otro")).toBeNull();
  });
});

describe("tramoLargo", () => {
  it("avisa si una etapa lleva mas de 12 h en curso sin pausar", () => {
    const e = etapa({ sector: "extrusion", orden: 1, estado: "en_curso", ultimoInicioEn: T0 });
    expect(tramoLargo(e, min(11 * 60))).toBe(false);
    expect(tramoLargo(e, min(13 * 60))).toBe(true);
    expect(tramoLargo({ ...e, estado: "pausada" }, min(13 * 60))).toBe(false);
  });
});
