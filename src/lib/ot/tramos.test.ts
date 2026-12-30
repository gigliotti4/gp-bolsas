import { describe, expect, it } from "vitest";
import { leerCarga, minutosTramo, planTramos, leerEdicionCarga, textoCarga, totalesConCambio, totalesSinCarga, type Carga } from "./tramos";

const T0 = new Date("2026-12-18T11:00:00Z");
const min = (n: number) => new Date(T0.getTime() + n * 60_000);

const campos = (c: Partial<{ producido: number | null; unidad: string; scrap: number | null; motivo: string; nota: string }> = {}) => ({
  producido: 120,
  unidad: "",
  scrap: 3,
  motivo: "",
  nota: "",
  ...c,
});

describe("leerCarga", () => {
  it("al pausar exige el motivo", () => {
    expect(leerCarga(campos(), { sector: "extrusion", tipo: "pausar", unidadEtapa: null })).toMatchObject({ ok: false });
    const r = leerCarga(campos({ motivo: "descanso" }), { sector: "extrusion", tipo: "pausar", unidadEtapa: null });
    expect(r).toEqual({ ok: true, carga: { producido: 120, unidad: "kg", scrap: 3, motivo: "descanso", nota: "" } });
  });
  it("'Otro' pide contar el motivo", () => {
    expect(leerCarga(campos({ motivo: "otro" }), { sector: "extrusion", tipo: "pausar", unidadEtapa: null })).toEqual({
      ok: false,
      error: "Contá por qué se para la máquina.",
    });
    expect(leerCarga(campos({ motivo: "otro", nota: "Se cortó el agua" }), { sector: "extrusion", tipo: "pausar", unidadEtapa: null }).ok).toBe(true);
  });
  it("un motivo inventado se rechaza", () => {
    expect(leerCarga(campos({ motivo: "siesta" }), { sector: "extrusion", tipo: "pausar", unidadEtapa: null }).ok).toBe(false);
  });
  it("en el cambio de turno y al terminar no hay motivo", () => {
    const r = leerCarga(campos({ motivo: "descanso" }), { sector: "extrusion", tipo: "turno", unidadEtapa: null });
    expect(r.ok && r.carga.motivo).toBeNull();
  });
  it("el scrap vacio es 0; lo producido vacio es obligatorio salvo al terminar una pausada", () => {
    const r = leerCarga(campos({ scrap: null }), { sector: "extrusion", tipo: "turno", unidadEtapa: null });
    expect(r.ok && r.carga.scrap).toBe(0);
    expect(leerCarga(campos({ producido: null }), { sector: "extrusion", tipo: "turno", unidadEtapa: null }).ok).toBe(false);
    const opc = leerCarga(campos({ producido: null, scrap: null }), { sector: "extrusion", tipo: "terminar", unidadEtapa: "kg", producidoOpcional: true });
    expect(opc.ok && opc.carga).toMatchObject({ producido: 0, scrap: 0 });
  });
  it("al terminar impresion el scrap es obligatorio, pero 0 vale", () => {
    const ctx = { sector: "impresion" as const, tipo: "terminar" as const, unidadEtapa: "m" as const, producidoOpcional: true };
    expect(leerCarga(campos({ unidad: "m", scrap: null }), ctx)).toMatchObject({ ok: false });
    expect(leerCarga(campos({ unidad: "m", scrap: 0 }), ctx).ok).toBe(true);
    expect(leerCarga(campos({ unidad: "m", scrap: null, motivo: "descanso" }), { ...ctx, tipo: "pausar" }).ok).toBe(true);
    expect(leerCarga(campos({ scrap: null }), { sector: "extrusion", tipo: "terminar", unidadEtapa: "kg" }).ok).toBe(true);
  });
  it("numeros negativos o ilegibles se rechazan", () => {
    expect(leerCarga(campos({ producido: -1 }), { sector: "extrusion", tipo: "turno", unidadEtapa: null }).ok).toBe(false);
    expect(leerCarga(campos({ scrap: Number.NaN }), { sector: "extrusion", tipo: "turno", unidadEtapa: null }).ok).toBe(false);
  });
  it("la unidad tiene que ser del sector y la misma con la que se viene cargando", () => {
    expect(leerCarga(campos({ unidad: "m" }), { sector: "extrusion", tipo: "turno", unidadEtapa: null }).ok).toBe(false);
    const imp = leerCarga(campos({ unidad: "" }), { sector: "impresion", tipo: "turno", unidadEtapa: null });
    expect(imp.ok && imp.carga.unidad).toBe("m");
    const sigue = leerCarga(campos({ unidad: "" }), { sector: "impresion", tipo: "turno", unidadEtapa: "kg" });
    expect(sigue.ok && sigue.carga.unidad).toBe("kg");
    expect(leerCarga(campos({ unidad: "m" }), { sector: "impresion", tipo: "turno", unidadEtapa: "kg" })).toEqual({
      ok: false,
      error: "Esta etapa se viene cargando en kg.",
    });
  });
});

const carga: Carga = { producido: 120, unidad: "kg", scrap: 3, motivo: "descanso", nota: "" };
const abierto = { id: 7, inicio: T0, maquinaId: 3, operarioId: 2 };
const enCurso = { estado: "en_curso", ultimoInicioEn: T0, maquinaId: 3 };

describe("planTramos", () => {
  it("iniciar y reanudar abren un tramo con la maquina y el operario", () => {
    expect(planTramos({ accion: "iniciar", ahora: T0, abierto: null, etapa: { estado: "pendiente", ultimoInicioEn: null, maquinaId: null }, maquinaId: 3, operarioId: 2 })).toEqual({
      abrir: { inicio: T0, maquinaId: 3, operarioId: 2 },
    });
    const r = planTramos({ accion: "reanudar", ahora: min(90), abierto: null, etapa: { estado: "pausada", ultimoInicioEn: null, maquinaId: 3 }, maquinaId: 1, operarioId: null });
    expect(r.abrir).toEqual({ inicio: min(90), maquinaId: 1, operarioId: null });
    expect(r.cerrar).toBeUndefined();
  });

  it("pausar cierra el abierto como parada, con el motivo y lo cargado", () => {
    expect(planTramos({ accion: "pausar", ahora: min(60), abierto, etapa: enCurso, carga })).toEqual({
      cerrar: { id: 7, inicio: T0, fin: min(60), maquinaId: 3, operarioId: 2, producido: 120, unidad: "kg", scrap: 3, cierre: "parada", motivo: "descanso", nota: null },
    });
  });

  it("una etapa iniciada antes de los tramos: el tramo se arma desde el ultimo inicio", () => {
    const r = planTramos({ accion: "pausar", ahora: min(60), abierto: null, etapa: { ...enCurso, ultimoInicioEn: min(10) }, carga });
    expect(r.cerrar).toMatchObject({ id: null, inicio: min(10), fin: min(60), maquinaId: 3, operarioId: null });
  });

  it("pausar sin carga (al cancelar la OT) cierra sin produccion", () => {
    const r = planTramos({ accion: "pausar", ahora: min(5), abierto, etapa: enCurso });
    expect(r.cerrar).toMatchObject({ id: 7, producido: null, scrap: null, motivo: null, cierre: "parada" });
  });

  it("el cambio de turno cierra el del que sale y abre el del que entra, a la misma hora y en la misma maquina", () => {
    const r = planTramos({ accion: "turno", ahora: min(480), abierto, etapa: enCurso, operarioId: 5, carga: { ...carga, motivo: null } });
    expect(r.cerrar).toMatchObject({ id: 7, fin: min(480), operarioId: 2, cierre: "turno", motivo: null, producido: 120 });
    expect(r.abrir).toEqual({ inicio: min(480), maquinaId: 3, operarioId: 5 });
  });

  it("terminar en curso cierra el abierto como fin", () => {
    const r = planTramos({ accion: "terminar", ahora: min(30), abierto, etapa: enCurso, carga: { ...carga, motivo: null } });
    expect(r).toEqual({ cerrar: expect.objectContaining({ id: 7, cierre: "fin", producido: 120 }) });
  });

  it("terminar una pausada: nada, o un tramo de cero minutos si se cargo algo mas", () => {
    const pausada = { estado: "pausada", ultimoInicioEn: null, maquinaId: 3 };
    expect(planTramos({ accion: "terminar", ahora: min(30), abierto: null, etapa: pausada, carga: { ...carga, producido: 0, scrap: 0, motivo: null } })).toEqual({});
    expect(planTramos({ accion: "terminar", ahora: min(30), abierto: null, etapa: pausada })).toEqual({});
    const r = planTramos({ accion: "terminar", ahora: min(30), abierto: null, etapa: pausada, carga: { ...carga, producido: 40, motivo: null } });
    expect(r.cerrar).toMatchObject({ id: null, inicio: min(30), fin: min(30), maquinaId: 3, producido: 40, cierre: "fin" });
  });

  it("reabrir no toca los tramos", () => {
    expect(planTramos({ accion: "reabrir", ahora: T0, abierto: null, etapa: { estado: "terminada", ultimoInicioEn: null, maquinaId: 3 } })).toEqual({});
  });
});

describe("minutosTramo y textoCarga", () => {
  it("cuenta hasta ahora si sigue abierto", () => {
    expect(minutosTramo({ inicio: T0, fin: min(45) }, min(100))).toBe(45);
    expect(minutosTramo({ inicio: T0, fin: null }, min(100))).toBe(100);
  });
  it("arma el texto de lo cargado", () => {
    expect(textoCarga({ producido: 1500, unidad: "m", scrap: 2.5 }, (n) => String(n))).toBe("1500 metros, scrap 2.5 kg");
  });
});

describe("totalesSinCarga", () => {
  it("resta lo producido y el scrap de la carga borrada", () => {
    expect(
      totalesSinCarga({ producido: 980, unidadProducido: "kg", merma: 10 }, { producido: 490, unidad: "kg", scrap: 0 }),
    ).toEqual({ producido: 490, merma: 10 });
  });
  it("no baja de 0 ni resta lo cargado en otra unidad", () => {
    expect(
      totalesSinCarga({ producido: 100, unidadProducido: "m", merma: 1 }, { producido: 50, unidad: "kg", scrap: 3 }),
    ).toEqual({ producido: 100, merma: 0 });
  });
});

describe("totalesConCambio y leerEdicionCarga", () => {
  it("corrige una carga: resta lo viejo y suma lo nuevo", () => {
    expect(
      totalesConCambio(
        { producido: 980, unidadProducido: "kg", merma: 10 },
        { producido: 490, unidad: "kg", scrap: 10 },
        { producido: 0, unidad: "kg", scrap: 10 },
      ),
    ).toEqual({ producido: 490, merma: 10, unidadProducido: "kg" });
  });
  it("vuelve a cargar un tramo borrado en una etapa sin unidad todavia", () => {
    expect(
      totalesConCambio(
        { producido: null, unidadProducido: null, merma: null },
        { producido: null, unidad: null, scrap: null },
        { producido: 120, unidad: "kg", scrap: 2 },
      ),
    ).toEqual({ producido: 120, merma: 2, unidadProducido: "kg" });
  });
  it("valida los numeros", () => {
    expect(leerEdicionCarga({ producido: 490, scrap: 0 })).toEqual({ ok: true, producido: 490, scrap: 0 });
    expect(leerEdicionCarga({ producido: null, scrap: 0 }).ok).toBe(false);
    expect(leerEdicionCarga({ producido: 1, scrap: -1 }).ok).toBe(false);
  });
});
