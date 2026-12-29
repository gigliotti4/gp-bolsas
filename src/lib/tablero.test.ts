import { describe, expect, it } from "vitest";
import {
  avanceMeta,
  claveDe,
  diaSemana,
  esFechaIso,
  finDeParada,
  horasDisponibles,
  inicioDelDia,
  metaDelDia,
  minutosDeParada,
  metaEntre,
  parteDeTramo,
  porHora,
  rangoDe,
  rangoMedido,
  resumirTablero,
  type ParadaTablero,
  type TramoTablero,
} from "./tablero";
import { PLAN_VACIO, type Cierre, type Plan } from "./calendario";

/** Hora argentina (UTC-3) -> instante. */
const ar = (fechaHora: string) => new Date(`${fechaHora}:00-03:00`);

describe("fechas", () => {
  it("valida fechas AAAA-MM-DD reales", () => {
    expect(esFechaIso("2026-12-18")).toBe(true);
    expect(esFechaIso("2026-02-30")).toBe(false);
    expect(esFechaIso("18/12/2026")).toBe(false);
    expect(esFechaIso(undefined)).toBe(false);
  });

  it("el dia de la semana va de lunes (1) a domingo (7)", () => {
    expect(diaSemana("2026-12-14")).toBe(1);
    expect(diaSemana("2026-12-18")).toBe(5);
    expect(diaSemana("2026-12-20")).toBe(7);
  });

  it("el dia empieza a las 00:00 hora argentina", () => {
    expect(inicioDelDia("2026-12-18").toISOString()).toBe("2026-12-18T03:00:00.000Z");
  });
});

describe("rangoDe", () => {
  it("la semana va de lunes a domingo", () => {
    const r = rangoDe("semana", "2026-12-18");
    expect(r.desde).toBe("2026-12-14");
    expect(r.hasta).toBe("2026-12-21");
    expect(r.titulo).toBe("Semana del 14/12 al 20/12/2026");
    expect(r.partes.map((p) => p.etiqueta)).toEqual(["lun 14/12", "mar 15/12", "mié 16/12", "jue 17/12", "vie 18/12", "sáb 19/12", "dom 20/12"]);
    expect(r.anterior).toBe("2026-12-07");
  });

  it("el mes tiene un renglon por dia y navega al mes vecino", () => {
    const r = rangoDe("mes", "2026-12-18");
    expect([r.desde, r.hasta, r.titulo]).toEqual(["2026-12-01", "2027-01-01", "Diciembre 2026"]);
    expect(r.partes).toHaveLength(31);
    expect(r.anterior).toBe("2026-11-01");
  });

  it("el año se detalla por mes", () => {
    const r = rangoDe("anio", "2026-12-18");
    expect([r.desde, r.hasta, r.titulo]).toEqual(["2026-01-01", "2027-01-01", "2026"]);
    expect(r.partes[1]).toEqual({ clave: "2026-02", desde: "2026-02-01", hasta: "2026-03-01", etiqueta: "Febrero" });
  });

  it("el dia se titula con el nombre del dia", () => {
    expect(rangoDe("dia", "2026-12-18").titulo).toBe("Viernes 18/12/2026");
  });
});

describe("meta de extrusion", () => {
  it("reparte las 12 t del mes entre los dias habiles", () => {
    // Diciembre 2026 tiene 23 dias de lunes a viernes.
    expect(metaDelDia("2026-12-18")).toBeCloseTo(12_000 / 23);
    expect(metaDelDia("2026-12-19")).toBe(0);
    expect(metaEntre("2026-12-01", "2027-01-01")).toBeCloseTo(12_000);
    expect(metaEntre("2026-01-01", "2027-01-01")).toBeCloseTo(144_000);
  });

  it("en el mes en curso dice cuanto hace falta por dia", () => {
    const r = rangoDe("mes", "2026-12-18");
    const a = avanceMeta(r, 8_000, ar("2026-12-18T10:00"));
    expect(a.enCurso).toBe(true);
    // Del 1 al 17 hay 13 dias habiles; quedan 10 contando hoy.
    expect(a.metaALaFecha).toBeCloseTo((12_000 / 23) * 13);
    expect(a.diasRestantes).toBe(10);
    expect(a.porDiaNecesario).toBeCloseTo(400);
  });

  it("un mes pasado no tiene ritmo necesario", () => {
    const a = avanceMeta(rangoDe("mes", "2026-11-05"), 12_500, ar("2026-12-18T10:00"));
    expect(a).toMatchObject({ enCurso: false, metaALaFecha: null, porDiaNecesario: null });
  });
});

describe("horasDisponibles", () => {
  const extrusora = { id: 3, horasPorDia: 24, diasPorSemana: 5 };
  const impresora = { id: 5, horasPorDia: 9, diasPorSemana: 5 };

  it("cuenta los dias habiles ya pasados y lo transcurrido de hoy", () => {
    const semana = rangoDe("semana", "2026-12-18");
    // Lunes a jueves completos (96 h) y el viernes hasta las 10:00.
    expect(horasDisponibles(extrusora, semana, ar("2026-12-18T10:00"))).toBeCloseTo(106);
    expect(horasDisponibles(impresora, semana, ar("2026-12-18T10:00"))).toBeCloseTo(45);
  });

  it("una semana pasada cuenta entera y el fin de semana no suma", () => {
    expect(horasDisponibles(extrusora, rangoDe("semana", "2026-12-07"), ar("2026-12-18T10:00"))).toBe(120);
  });
});

describe("parteDeTramo", () => {
  const a = inicioDelDia("2026-12-18");
  const b = inicioDelDia("2026-12-19");
  const ahora = ar("2026-12-19T12:00");

  it("reparte un tramo que cruza la medianoche en proporcion al tiempo", () => {
    const t = { inicio: ar("2026-12-18T22:00"), fin: ar("2026-12-19T06:00") };
    expect(parteDeTramo(t, a, b, ahora)).toEqual({ minutos: 120, fraccion: 0.25 });
  });

  it("un tramo abierto llega hasta ahora", () => {
    const t = { inicio: ar("2026-12-18T20:00"), fin: null };
    expect(parteDeTramo(t, a, b, ahora).minutos).toBe(240);
  });

  it("una carga sin duracion cae en el dia de su inicio", () => {
    const t = { inicio: ar("2026-12-18T15:00"), fin: ar("2026-12-18T15:00") };
    expect(parteDeTramo(t, a, b, ahora)).toEqual({ minutos: 0, fraccion: 1 });
    expect(parteDeTramo(t, b, inicioDelDia("2026-12-20"), ahora)).toEqual({ minutos: 0, fraccion: 0 });
  });
});

describe("finDeParada", () => {
  const ahora = ar("2026-12-18T12:00");
  const base = { fin: ar("2026-12-18T08:00"), siguienteInicio: null, estadoEtapa: "pausada", terminadaEn: null, estadoOt: "en_produccion" };

  it("termina cuando la etapa vuelve a arrancar", () => {
    expect(finDeParada({ ...base, siguienteInicio: ar("2026-12-18T09:00") }, ahora)).toEqual(ar("2026-12-18T09:00"));
  });

  it("si sigue pausada, dura hasta ahora", () => {
    expect(finDeParada(base, ahora)).toEqual(ahora);
  });

  it("si la etapa se termino estando parada, dura hasta que se termino", () => {
    expect(finDeParada({ ...base, estadoEtapa: "terminada", terminadaEn: ar("2026-12-18T10:00") }, ahora)).toEqual(ar("2026-12-18T10:00"));
  });

  it("con la OT cancelada no se sigue contando", () => {
    expect(finDeParada({ ...base, estadoOt: "cancelada" }, ahora)).toEqual(base.fin);
  });
});

describe("resumirTablero", () => {
  const ahora = ar("2026-12-18T20:00");
  const rango = rangoDe("semana", "2026-12-18");
  const extrusora = { sector: "extrusion", maquinaId: 3, horasPorDia: 24, diasPorSemana: 5 } as const;
  const impresora = { sector: "impresion", maquinaId: 6, horasPorDia: 9, diasPorSemana: 5 } as const;
  const tramo = (t: Partial<TramoTablero>): TramoTablero => ({
    sector: "extrusion",
    maquinaId: 3,
    operarioId: 10,
    inicio: ar("2026-12-17T06:00"),
    fin: ar("2026-12-17T14:00"),
    producido: 400,
    unidad: "kg",
    scrap: 8,
    ...t,
  });

  it("suma por sector, maquina, persona y dia, y la meta solo con maquinas propias", () => {
    const r = resumirTablero(
      [
        tramo({}),
        // Turno noche: de 22 a 6, 2 h el jueves (75 kg) y 6 h el viernes (225 kg).
        tramo({ inicio: ar("2026-12-17T22:00"), fin: ar("2026-12-18T06:00"), producido: 300, operarioId: 11, scrap: 4 }),
        // Extrusion de un tercero: no cuenta para la meta.
        tramo({ maquinaId: null, operarioId: null, producido: 1_000, scrap: 0 }),
        tramo({ sector: "impresion", maquinaId: 6, producido: 5_000, unidad: "m", scrap: 2 }),
      ],
      [],
      rango,
      ahora,
    );
    expect(r.porSector.extrusion.producido.kg).toBe(1_700);
    expect(r.porSector.extrusion.scrap).toBe(12);
    expect(r.extrusionPlanta).toBe(700);
    expect(r.porMaquina.get(claveDe("extrusion", 3))?.minutos).toBe(960);
    expect(r.porMaquina.get(claveDe("extrusion", null))?.producido.kg).toBe(1_000);
    expect(r.porPersona.get(claveDe("extrusion", 11))?.producido.kg).toBe(300);
    expect(r.porParte.get("2026-12-17")?.get(claveDe("extrusion", 3))?.producido.kg).toBe(475);
    expect(r.porParte.get("2026-12-18")?.get(claveDe("extrusion", 3))?.producido.kg).toBe(225);
    expect(r.extrusionPorParte.get("2026-12-18")).toBe(225);
    expect(r.porSector.impresion.producido.m).toBe(5_000);
    expect(porHora(r.porMaquina.get(claveDe("extrusion", 3))!, "kg")).toBeCloseTo(700 / 16);
  });

  it("deja afuera lo de otros periodos", () => {
    const r = resumirTablero([tramo({ inicio: ar("2026-12-10T06:00"), fin: ar("2026-12-10T14:00") })], [], rango, ahora);
    expect(r.porSector.extrusion.minutos).toBe(0);
    expect(r.porMaquina.size).toBe(0);
  });

  it("cuenta las paradas que empiezan en el periodo y las horas que caen en el", () => {
    const paradas: ParadaTablero[] = [
      { ...extrusora, motivo: "falla", desde: ar("2026-12-17T14:00"), hasta: ar("2026-12-17T16:30") },
      // Empezo la semana anterior (un domingo, que no cuenta): suma las 2 h del lunes pero no se cuenta de nuevo.
      { ...extrusora, motivo: "falta_material", desde: ar("2026-12-13T20:00"), hasta: ar("2026-12-14T02:00") },
      // Sigue parada: cuenta hasta ahora.
      { ...impresora, motivo: "falla", desde: ar("2026-12-18T19:00"), hasta: ar("2026-12-19T08:00") },
      // Fin de turno de una maquina de 9 h: se cuenta, pero sin horas.
      { ...impresora, motivo: "fin_turno", desde: ar("2026-12-16T17:00"), hasta: ar("2026-12-17T08:00") },
    ];
    const r = resumirTablero([], paradas, rango, ahora);
    expect(r.paradasPorMotivo.get("falla")?.extrusion).toEqual({ cantidad: 1, minutos: 150 });
    expect(r.paradasPorMotivo.get("falla")?.impresion).toEqual({ cantidad: 1, minutos: 60 });
    expect(r.paradasPorMotivo.get("falta_material")?.extrusion).toEqual({ cantidad: 0, minutos: 120 });
    expect(r.paradasPorMotivo.get("fin_turno")?.impresion).toEqual({ cantidad: 1, minutos: 0 });
    expect(r.paradasPorMaquina.get(claveDe("extrusion", 3))).toBe(1);
  });

  it("el fin de semana de una maquina de 5 dias no suma horas de parada", () => {
    const p: ParadaTablero = { ...extrusora, motivo: "falla", desde: ar("2026-12-11T22:00"), hasta: ar("2026-12-14T06:00") };
    // Viernes de 22 a 24 y lunes de 0 a 6.
    expect(minutosDeParada(p, inicioDelDia("2026-12-07"), inicioDelDia("2026-12-21"), ahora)).toBe(480);
    expect(minutosDeParada({ ...p, diasPorSemana: 7 }, inicioDelDia("2026-12-07"), inicioDelDia("2026-12-21"), ahora)).toBe(56 * 60);
  });
});

describe("calendario e inicio de la medicion", () => {
  const feriado: Cierre = { desde: "2026-12-08", hasta: "2026-12-08", maquinaId: null, motivo: "feriado", detalle: null };
  const navidad: Cierre = { ...feriado, desde: "2026-12-25", hasta: "2026-12-25" };
  const service: Cierre = { desde: "2026-12-14", hasta: "2026-12-15", maquinaId: 3, motivo: "mantenimiento", detalle: null };
  const plan: Plan = { ...PLAN_VACIO, cierres: [feriado, navidad, service], metas: [{ mes: "2026-12", kg: 10_500 }] };

  it("los feriados no llevan meta y la reparten entre los demas dias; el service de una maquina no la cambia", () => {
    expect(metaDelDia("2026-12-08", plan)).toBe(0);
    expect(metaDelDia("2026-12-14", plan)).toBeCloseTo(10_500 / 21);
    expect(metaEntre("2026-12-01", "2027-01-01", plan)).toBeCloseTo(10_500);
    // Del 18 al 31 quedan 10 dias de semana menos Navidad.
    expect(avanceMeta(rangoDe("mes", "2026-12-18"), 0, ar("2026-12-18T10:00"), plan).diasRestantes).toBe(9);
  });

  it("un mes entero cerrado no tiene meta", () => {
    const vacaciones: Cierre = { ...feriado, desde: "2027-01-01", hasta: "2027-01-31" };
    expect(metaEntre("2027-01-01", "2027-02-01", { ...plan, cierres: [vacaciones] })).toBe(0);
  });

  it("descuenta de las horas disponibles los cierres de la planta y los de esa maquina", () => {
    const ahora = ar("2026-12-28T10:00");
    const m = (id: number) => ({ id, horasPorDia: 24, diasPorSemana: 5 });
    expect(horasDisponibles(m(3), rangoDe("semana", "2026-12-14"), ahora, plan.cierres)).toBe(72);
    expect(horasDisponibles(m(1), rangoDe("semana", "2026-12-14"), ahora, plan.cierres)).toBe(120);
    expect(horasDisponibles(m(1), rangoDe("semana", "2026-12-08"), ahora, plan.cierres)).toBe(96);
  });

  it("un feriado no suma horas de parada", () => {
    const p: ParadaTablero = { sector: "extrusion", maquinaId: 1, motivo: "falla", horasPorDia: 24, diasPorSemana: 5, desde: ar("2026-12-07T22:00"), hasta: ar("2026-12-09T03:00") };
    expect(minutosDeParada(p, inicioDelDia("2026-12-07"), inicioDelDia("2026-12-14"), ar("2026-12-18T10:00"), plan.cierres)).toBe(5 * 60);
  });

  it("lo anterior al inicio de la medicion no entra", () => {
    const mes = rangoDe("mes", "2026-12-18");
    expect(rangoMedido(mes, null)).toBe(mes);
    expect(rangoMedido(mes, "2026-11-01")).toBe(mes);
    const r = rangoMedido(mes, "2026-12-14");
    expect([r.desde, r.hasta, r.partes.length]).toEqual(["2026-12-14", "2027-01-01", 31]);
    expect(r.partes[0]).toMatchObject({ desde: "2026-12-02", hasta: "2026-12-02" });
    expect(r.partes[13]).toEqual(mes.partes[13]);
    const futuro = rangoMedido(mes, "2027-01-04");
    expect(futuro.desde).toBe(futuro.hasta);
    expect(metaEntre(futuro.desde, futuro.hasta)).toBe(0);
    expect(rangoMedido(rangoDe("anio", "2026-12-18"), "2026-12-14").partes[11]).toMatchObject({ desde: "2026-12-14", hasta: "2027-01-01" });
  });

  it("distingue no tener cargas de haber hecho 0", () => {
    const abierto: TramoTablero = { sector: "extrusion", maquinaId: 1, operarioId: null, inicio: ar("2026-12-18T08:00"), fin: null, producido: null, unidad: null, scrap: null };
    const dia = rangoDe("dia", "2026-12-18");
    const ahora = ar("2026-12-18T10:00");
    const sin = resumirTablero([abierto], [], dia, ahora);
    expect([sin.porSector.extrusion.cargas, sin.extrusionCargas, sin.porSector.extrusion.minutos]).toEqual([0, 0, 120]);
    const cero = resumirTablero([{ ...abierto, fin: ar("2026-12-18T09:00"), producido: 0, unidad: "kg" }], [], dia, ahora);
    expect([cero.porSector.extrusion.cargas, cero.extrusionCargas, cero.extrusionPlanta]).toEqual([1, 1, 0]);
  });
});
