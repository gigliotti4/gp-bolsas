import { describe, expect, it } from "vitest";
import {
  agruparPorMaquina,
  SIN_MAQUINA,
  codigoExtrusoraDeOt,
  elegirMaquinaAsignada,
  elegirMaquinaInicio,
  elegirOperario,
  extrusionDeTercero,
  FUERA_DE_PLANTA,
  horasSemana,
  maquinaAlPasarAProduccion,
  maquinaDesdeCampos,
  maquinaSchema,
  maquinasDelSector,
  maquinaSugerida,
  operariosDelSector,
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

describe("operariosDelSector y elegirOperario", () => {
  // El personal son los usuarios con sector; los de oficina (sin sector) no trabajan en las maquinas.
  const gente = [
    { id: 1, nombre: "Walter", sector: "extrusion" as const, activo: true },
    { id: 2, nombre: "Dalila", sector: null, activo: true },
    { id: 3, nombre: "Nicolás", sector: "impresion" as const, activo: true },
    { id: 4, nombre: "Beto", sector: "extrusion" as const, activo: false },
    { id: 5, nombre: "Marino", sector: "extrusion" as const, activo: true },
  ];
  it("los activos del sector, por nombre; sin los de oficina", () => {
    expect(operariosDelSector(gente, "extrusion").map((o) => o.nombre)).toEqual(["Marino", "Walter"]);
    expect(operariosDelSector(gente, "confeccion")).toEqual([]);
  });
  it("con personal en el sector hay que elegir; sin personal queda sin dato", () => {
    expect(elegirOperario("", gente, "extrusion")).toEqual({ ok: false, error: "Elegí quién trabaja en la máquina." });
    expect(elegirOperario("", gente, "confeccion")).toEqual({ ok: true, operarioId: null });
    expect(elegirOperario("1", gente, "extrusion")).toEqual({ ok: true, operarioId: 1 });
  });
  it("rechaza a alguien de otro sector, de oficina o que no esta activo", () => {
    expect(elegirOperario("3", gente, "extrusion").ok).toBe(false);
    expect(elegirOperario("2", gente, "extrusion").ok).toBe(false);
    expect(elegirOperario("4", gente, "extrusion").ok).toBe(false);
    expect(elegirOperario("99", gente, "extrusion").ok).toBe(false);
  });
});

describe("maquinaAlPasarAProduccion", () => {
  it("asigna la extrusora propia que pide la OT", () => {
    expect(maquinaAlPasarAProduccion(PLANTA, "2")).toBe(2);
    expect(maquinaAlPasarAProduccion(PLANTA, "1 + MicroPerf")).toBe(1);
  });
  it("sin numero, de un tercero o inexistente queda sin asignar", () => {
    expect(maquinaAlPasarAProduccion(PLANTA, null)).toBeNull();
    expect(maquinaAlPasarAProduccion(PLANTA, "Unifilm")).toBeNull();
    expect(maquinaAlPasarAProduccion(PLANTA, "9")).toBeNull();
  });
});

describe("elegirMaquinaAsignada", () => {
  it("vacio quita la maquina", () => {
    expect(elegirMaquinaAsignada("", PLANTA, "impresion")).toEqual({ ok: true, maquinaId: null });
  });
  it("acepta una maquina activa del sector", () => {
    expect(elegirMaquinaAsignada("5", PLANTA, "impresion")).toEqual({ ok: true, maquinaId: 5 });
  });
  it("rechaza otra del sector, una desactivada o fuera de planta", () => {
    expect(elegirMaquinaAsignada("1", PLANTA, "impresion").ok).toBe(false);
    expect(elegirMaquinaAsignada("8", PLANTA, "confeccion").ok).toBe(false);
    expect(elegirMaquinaAsignada(FUERA_DE_PLANTA, PLANTA, "extrusion").ok).toBe(false);
  });
});

describe("agruparPorMaquina", () => {
  it("agrupa por maquina, conserva el orden de cada grupo y deja sin asignar al final", () => {
    const g = agruparPorMaquina([
      { id: 1, maquina: null },
      { id: 2, maquina: "Extrusora 2" },
      { id: 3, maquina: "Extrusora 1" },
      { id: 4, maquina: "Extrusora 2" },
    ]);
    expect(g.map((x) => [x.maquina, x.tareas.map((t) => t.id)])).toEqual([
      ["Extrusora 1", [3]],
      ["Extrusora 2", [2, 4]],
      [SIN_MAQUINA, [1]],
    ]);
  });
});
