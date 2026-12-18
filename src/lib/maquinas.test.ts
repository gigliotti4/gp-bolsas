import { describe, expect, it } from "vitest";
import {
  codigoExtrusoraDeOt,
  elegirMaquinaInicio,
  extrusionDeTercero,
  FUERA_DE_PLANTA,
  horasSemana,
  maquinaDesdeCampos,
  maquinaSchema,
  maquinasDelSector,
  maquinaSugerida,
  operarioSchema,
  type MaquinaMinima,
} from "./maquinas";

const m = (id: number, sector: MaquinaMinima["sector"], nombre: string, extra: Partial<MaquinaMinima> = {}): MaquinaMinima => ({
  id,
  sector,
  nombre,
  codigo: null,
  activa: true,
  principal: false,
  orden: id,
  ...extra,
});

const PLANTA: MaquinaMinima[] = [
  m(1, "extrusion", "Extrusora 1", { codigo: "1" }),
  m(2, "extrusion", "Extrusora 2", { codigo: "2" }),
  m(3, "extrusion", "Extrusora 3", { codigo: "3", principal: true }),
  m(4, "impresion", "Impresora 1 (4 colores)"),
  m(5, "impresion", "Impresora 2 (6 colores)", { principal: true }),
  m(6, "confeccion", "Fondo 1 (2 pistas)"),
  m(7, "confeccion", "Fondo 2 (4 pistas)", { principal: true }),
  m(8, "confeccion", "Troqueladora vieja", { activa: false }),
];

describe("horasSemana", () => {
  it("extrusora 24 h x 5 dias = 120 h; un turno de 9 h = 45 h", () => {
    expect(horasSemana({ horasPorDia: 24, diasPorSemana: 5 })).toBe(120);
    expect(horasSemana({ horasPorDia: 9, diasPorSemana: 5 })).toBe(45);
  });
});

describe("maquinasDelSector", () => {
  it("solo las activas del sector, en orden", () => {
    expect(maquinasDelSector(PLANTA, "confeccion").map((x) => x.id)).toEqual([6, 7]);
    expect(maquinasDelSector(PLANTA, "extrusion").map((x) => x.nombre)).toEqual(["Extrusora 1", "Extrusora 2", "Extrusora 3"]);
  });
});

describe("codigoExtrusoraDeOt / extrusionDeTercero", () => {
  it("toma el numero de la maquina propia, con o sin accesorios", () => {
    expect(codigoExtrusoraDeOt("1")).toBe("1");
    expect(codigoExtrusoraDeOt("1 + MicroPerf")).toBe("1");
    expect(codigoExtrusoraDeOt("2 + Extruder Banda")).toBe("2");
    expect(codigoExtrusoraDeOt("3")).toBe("3");
  });
  it("un tercero o la OT sin maquina no tienen numero", () => {
    expect(codigoExtrusoraDeOt("Unifilm")).toBeNull();
    expect(codigoExtrusoraDeOt(null)).toBeNull();
    expect(extrusionDeTercero("Gonza-Plast")).toBe(true);
    expect(extrusionDeTercero("Terceros")).toBe(true);
    expect(extrusionDeTercero("3")).toBe(false);
    expect(extrusionDeTercero(null)).toBe(false);
    expect(extrusionDeTercero("")).toBe(false);
  });
});

describe("maquinaSugerida", () => {
  it("en extrusion propone la extrusora que pide la OT", () => {
    expect(maquinaSugerida(PLANTA, "extrusion", "3")).toBe(3);
    expect(maquinaSugerida(PLANTA, "extrusion", "1 + MicroPerf")).toBe(1);
  });
  it("sin dato en la OT, un tercero o varias maquinas: que elija el operario", () => {
    expect(maquinaSugerida(PLANTA, "extrusion", null)).toBeNull();
    expect(maquinaSugerida(PLANTA, "extrusion", "Unifilm")).toBeNull();
    expect(maquinaSugerida(PLANTA, "impresion", null)).toBeNull();
  });
  it("si el sector tiene una sola maquina activa, esa", () => {
    const una = [m(1, "impresion", "Impresora 2 (6 colores)"), m(2, "impresion", "Impresora 1", { activa: false })];
    expect(maquinaSugerida(una, "impresion", null)).toBe(1);
  });
  it("si la extrusora de la OT esta desactivada no la propone", () => {
    const sin3 = PLANTA.map((x) => (x.id === 3 ? { ...x, activa: false } : x));
    expect(maquinaSugerida(sin3, "extrusion", "3")).toBeNull();
  });
});

describe("elegirMaquinaInicio", () => {
  it("acepta una maquina activa del sector", () => {
    expect(elegirMaquinaInicio("5", PLANTA, "impresion")).toEqual({ ok: true, maquinaId: 5 });
  });
  it("rechaza una de otro sector, una desactivada o un valor inventado", () => {
    expect(elegirMaquinaInicio("5", PLANTA, "extrusion").ok).toBe(false);
    expect(elegirMaquinaInicio("8", PLANTA, "confeccion").ok).toBe(false);
    expect(elegirMaquinaInicio("abc", PLANTA, "confeccion").ok).toBe(false);
  });
  it("exige elegir si el sector tiene maquinas", () => {
    expect(elegirMaquinaInicio("", PLANTA, "confeccion")).toEqual({ ok: false, error: "Elegí la máquina en la que se trabaja." });
    expect(elegirMaquinaInicio(null, PLANTA, "confeccion").ok).toBe(false);
  });
  it("sin maquinas cargadas en el sector no traba la tablet", () => {
    expect(elegirMaquinaInicio("", [], "impresion")).toEqual({ ok: true, maquinaId: null });
  });
  it("fuera de planta solo en extrusion (lo hace un tercero)", () => {
    expect(elegirMaquinaInicio(FUERA_DE_PLANTA, PLANTA, "extrusion")).toEqual({ ok: true, maquinaId: null });
    expect(elegirMaquinaInicio(FUERA_DE_PLANTA, PLANTA, "impresion").ok).toBe(false);
  });
});

describe("maquinaDesdeCampos", () => {
  const campos = { nombre: "Extrusora 4", sector: "extrusion", codigo: " 4 ", horasPorDia: 24, diasPorSemana: 5, principal: true, activa: true };
  it("arma la maquina y guarda el numero de la OT solo en extrusion", () => {
    const r = maquinaDesdeCampos(campos);
    expect(r.success && r.data.codigo).toBe("4");
    const imp = maquinaDesdeCampos({ ...campos, nombre: "Impresora 3", sector: "impresion" });
    expect(imp.success && imp.data.codigo).toBeNull();
  });
  it("sin numero en la OT queda null; uno que no es numero se rechaza", () => {
    const r = maquinaDesdeCampos({ ...campos, codigo: "" });
    expect(r.success && r.data.codigo).toBeNull();
    expect(maquinaDesdeCampos({ ...campos, codigo: "tres" }).success).toBe(false);
  });
  it("horas vacias o ilegibles se rechazan", () => {
    expect(maquinaDesdeCampos({ ...campos, horasPorDia: null }).success).toBe(false);
    expect(maquinaDesdeCampos({ ...campos, diasPorSemana: Number.NaN }).success).toBe(false);
  });
});

describe("maquinaSchema", () => {
  const base = { nombre: "Extrusora 4", sector: "extrusion", codigo: null, horasPorDia: 24, diasPorSemana: 5, principal: false, activa: true };
  it("acepta una maquina valida", () => {
    expect(maquinaSchema.safeParse(base).success).toBe(true);
  });
  it("rechaza horas y dias fuera de rango", () => {
    expect(maquinaSchema.safeParse({ ...base, horasPorDia: 0 }).success).toBe(false);
    expect(maquinaSchema.safeParse({ ...base, horasPorDia: 25 }).success).toBe(false);
    expect(maquinaSchema.safeParse({ ...base, diasPorSemana: 8 }).success).toBe(false);
    expect(maquinaSchema.safeParse({ ...base, diasPorSemana: 5.5 }).success).toBe(false);
    expect(maquinaSchema.safeParse({ ...base, horasPorDia: Number.NaN }).success).toBe(false);
  });
  it("exige nombre", () => {
    expect(maquinaSchema.safeParse({ ...base, nombre: " " }).success).toBe(false);
  });
});

describe("operarioSchema", () => {
  it("el sector es opcional (varios sectores)", () => {
    expect(operarioSchema.safeParse({ nombre: "Gastón", sector: null, activo: true }).success).toBe(true);
    expect(operarioSchema.safeParse({ nombre: "Nico", sector: "impresion", activo: true }).success).toBe(true);
    expect(operarioSchema.safeParse({ nombre: "Nico", sector: "pañol", activo: true }).success).toBe(false);
  });
});
