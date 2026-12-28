import { describe, expect, it } from "vitest";
import type { OtCalculo } from "./ot/calculo";
import type { OtDatos } from "./ot/input";
import type { EstadoEtapa } from "./ot/opciones";
import {
  ALFABETO_CODIGO,
  LARGO_CODIGO,
  avanceEtapa,
  estadoMaquina,
  etapaQueFalta,
  formatearCodigo,
  generarCodigo,
  normalizarCodigo,
  objetivoSector,
  repartirPantalla,
  urgenciaEntrega,
  medidaParaRitmo,
  tiempoRestante,
} from "./pantalla";

describe("codigo de pantalla", () => {
  it("genera codigos del largo y alfabeto pedidos", () => {
    for (let i = 0; i < 50; i++) {
      const c = generarCodigo();
      expect(c).toHaveLength(LARGO_CODIGO);
      for (const ch of c) expect(ALFABETO_CODIGO).toContain(ch);
    }
  });

  it("descarta los bytes que no entran parejo en el alfabeto", () => {
    // 30 letras: de 240 a 255 se descartan; 0 -> "2", 29 -> "Z", 30 -> "2" otra vez.
    let llamada = 0;
    const fijo = (n: number) => {
      llamada++;
      return Uint8Array.from({ length: n }, (_, i) => (llamada === 1 && i < 5 ? 250 : i === 5 ? 29 : 30));
    };
    expect(generarCodigo(fijo)).toBe("Z222222222");
  });

  it("entiende lo que se tipea con guion, espacios o minusculas", () => {
    expect(normalizarCodigo("abcde-fghjk")).toBe("ABCDEFGHJK");
    expect(normalizarCodigo(" ABCDE FGHJK ")).toBe("ABCDEFGHJK");
    expect(formatearCodigo("ABCDEFGHJK")).toBe("ABCDE-FGHJK");
  });

  it("rechaza codigos de otro largo o con letras que no usa", () => {
    expect(normalizarCodigo("ABCDE-FGHJ")).toBeNull();
    expect(normalizarCodigo("ABCDE-FGHJKM")).toBeNull();
    expect(normalizarCodigo("ABCDE-FGHJ0")).toBeNull();
    expect(normalizarCodigo("ABCDE-FGHJI")).toBeNull();
    expect(normalizarCodigo("ABCDE/FGHJK")).toBeNull();
  });
});

const datos = (metros: number) => ({ extrusion: { metros } }) as unknown as OtDatos;
const calculo = (kgTotal: number, bolsasAprox: number) => ({ kgTotal, bolsasAprox }) as unknown as OtCalculo;

describe("avance de la etapa", () => {
  it("toma el objetivo de cada sector en su unidad", () => {
    expect(objetivoSector(datos(4000), calculo(320, 10000), "extrusion")).toEqual({ cantidad: 320, unidad: "kg" });
    expect(objetivoSector(datos(4000), calculo(320, 10000), "impresion")).toEqual({ cantidad: 4000, unidad: "m" });
    expect(objetivoSector(datos(4000), calculo(320, 10000), "confeccion")).toEqual({ cantidad: 10000, unidad: "unidades" });
    // Sin bolsas calculadas (p. ej. bobina) confeccion se mide en kg.
    expect(objetivoSector(datos(4000), calculo(320, 0), "confeccion")).toEqual({ cantidad: 320, unidad: "kg" });
    expect(objetivoSector(datos(0), calculo(0, 0), "impresion")).toBeNull();
  });

  it("compara lo cargado con el objetivo en la misma unidad", () => {
    expect(avanceEtapa(120, "kg", { cantidad: 320, unidad: "kg" })).toEqual({ hecho: 120, unidad: "kg", objetivo: 320, fraccion: 0.375 });
    // Sin carga todavia: 0 de lo pedido.
    expect(avanceEtapa(null, null, { cantidad: 320, unidad: "kg" })).toEqual({ hecho: 0, unidad: "kg", objetivo: 320, fraccion: 0 });
    // Puede pasarse de lo pedido.
    expect(avanceEtapa(350, "kg", { cantidad: 320, unidad: "kg" })?.fraccion).toBeCloseTo(1.094, 3);
  });

  it("en otra unidad muestra lo hecho sin porcentaje", () => {
    expect(avanceEtapa(80, "kg", { cantidad: 4000, unidad: "m" })).toEqual({ hecho: 80, unidad: "kg", objetivo: null, fraccion: null });
    expect(avanceEtapa(null, null, null)).toBeNull();
    expect(avanceEtapa(0, "kg", null)).toBeNull();
  });
});

describe("urgencia de la entrega", () => {
  it("separa vencidas, hoy, proximos dos dias y el resto", () => {
    expect(urgenciaEntrega("2026-12-20", "2026-12-21")).toBe("vencida");
    expect(urgenciaEntrega("2026-12-21", "2026-12-21")).toBe("hoy");
    expect(urgenciaEntrega("2026-12-23", "2026-12-21")).toBe("pronto");
    expect(urgenciaEntrega("2026-12-24", "2026-12-21")).toBe("normal");
  });
});

type T = { id: number; etapa: { estado: EstadoEtapa; maquinaId: number | null }; habilitada: boolean };
const t = (id: number, estado: EstadoEtapa, maquinaId: number | null, habilitada = true): T => ({ id, etapa: { estado, maquinaId }, habilitada });

describe("reparto de la pantalla", () => {
  const maquinas = [
    { id: 1, nombre: "Extrusora 1", activa: true },
    { id: 2, nombre: "Extrusora 2", activa: true },
    { id: 3, nombre: "Extrusora vieja", activa: false },
    { id: 4, nombre: "Extrusora 4", activa: false },
  ];

  it("pone cada tarea en su maquina, lo en curso primero", () => {
    const r = repartirPantalla([t(1, "pausada", 1), t(2, "en_curso", 1), t(3, "pendiente", null), t(4, "pendiente", null, false)], maquinas);
    expect(r.porMaquina.map((x) => [x.maquina.id, x.tareas.map((y) => y.id)])).toEqual([
      [1, [2, 1]],
      [2, []],
    ]);
    expect(r.paraHacer.map((x) => x.id)).toEqual([3]);
    expect(r.despues.map((x) => x.id)).toEqual([4]);
    expect(r.sinMaquina).toEqual([]);
  });

  it("muestra una maquina inactiva solo si tiene trabajo, y aparte lo que no tiene maquina", () => {
    const r = repartirPantalla([t(1, "en_curso", 3), t(2, "en_curso", null), t(3, "pausada", 99)], maquinas);
    expect(r.porMaquina.map((x) => x.maquina.id)).toEqual([1, 2, 3]);
    expect(r.porMaquina[2].tareas.map((x) => x.id)).toEqual([1]);
    expect(r.sinMaquina.map((x) => x.id)).toEqual([2, 3]);
  });

  it("dice si la maquina trabaja, esta parada o libre", () => {
    expect(estadoMaquina([t(1, "pausada", 1), t(2, "en_curso", 1)])).toBe("trabajando");
    expect(estadoMaquina([t(1, "pausada", 1)])).toBe("parada");
    expect(estadoMaquina([])).toBe("libre");
  });

  it("encuentra la etapa anterior que falta", () => {
    const etapas = [
      { orden: 3, estado: "pendiente" as const, sector: "confeccion" },
      { orden: 1, estado: "terminada" as const, sector: "extrusion" },
      { orden: 2, estado: "en_curso" as const, sector: "impresion" },
    ];
    expect(etapaQueFalta(etapas, 3)?.sector).toBe("impresion");
    expect(etapaQueFalta(etapas, 2)).toBeNull();
  });
});

describe("esUrgente y colaDeMaquina", () => {
  it("reconoce la prioridad urgente", async () => {
    const { esUrgente } = await import("./pantalla");
    expect(esUrgente({ prioridad: "Urgente" })).toBe(true);
    expect(esUrgente({})).toBe(false);
  });
  it("lista lo asignado a la maquina: primero lo que se puede empezar, despues lo que espera", async () => {
    const { colaDeMaquina } = await import("./pantalla");
    const t = (id: number) => ({ etapa: { id } });
    const maq = new Map([
      [1, "Impresora 1"],
      [2, "Impresora 2"],
      [3, "Impresora 1"],
      [4, "Impresora 1"],
      [5, "Impresora 1"],
    ]);
    const r = colaDeMaquina([t(1), t(2), t(3)], [t(4), t(5), t(6)], maq, "Impresora 1", 3);
    expect(r.tareas.map((x) => x.etapa.id)).toEqual([1, 3, 4]);
    expect(r.resto).toBe(1);
  });
});

describe("tiempo restante", () => {
  const avance = { hecho: 0, unidad: "kg" as const, objetivo: 2200, fraccion: 0 };
  it("sin ritmo real usa el estimado de la OT (ejemplo de la guia: 2.200 kg a 35 kg/h = 62 h 51 min)", () => {
    const r = tiempoRestante(avance, 0, (2200 / 35) * 60);
    expect(r?.real).toBe(false);
    expect(r?.ritmo).toBeCloseTo(35, 6);
    expect(Math.floor(r!.minutos / 60)).toBe(62);
    expect(Math.round(r!.minutos % 60)).toBe(51);
  });
  it("desde la media hora usa el ritmo real, sin paradas", () => {
    const r = tiempoRestante({ ...avance, hecho: 100, fraccion: 100 / 2200 }, 240, (2200 / 35) * 60);
    expect(r?.real).toBe(true);
    expect(r?.ritmo).toBe(25);
    expect(r?.minutos).toBe((2100 / 25) * 60);
  });
  it("con menos de media hora todavia usa el estimado", () => {
    expect(tiempoRestante({ ...avance, hecho: 10, fraccion: 10 / 2200 }, 20, 60)?.real).toBe(false);
  });
  it("si ya llego o no se puede comparar, no dice nada", () => {
    expect(tiempoRestante({ ...avance, hecho: 2300, fraccion: 2300 / 2200 }, 600, 60)).toBeNull();
    expect(tiempoRestante({ hecho: 10, unidad: "kg", objetivo: null, fraccion: null }, 600, 60)).toBeNull();
    expect(tiempoRestante(avance, 0, 0)).toBeNull();
    expect(tiempoRestante(null, 0, 60)).toBeNull();
  });
});

describe("medida para el ritmo", () => {
  const ahora = new Date("2026-12-28T15:00:00Z");
  const etapa = { producido: 100, minutosTrabajados: 120, estado: "en_curso" as const, ultimoInicioEn: new Date("2026-12-28T14:00:00Z") };
  it("por bobinas suma las del tramo abierto y su tiempo", () => {
    expect(medidaParaRitmo(etapa, 40, ahora)).toEqual({ producido: 140, minutos: 180 });
  });
  it("sin bobinas o pausada, solo lo cerrado", () => {
    expect(medidaParaRitmo(etapa, null, ahora)).toEqual({ producido: 100, minutos: 120 });
    expect(medidaParaRitmo({ ...etapa, estado: "pausada" }, 40, ahora)).toEqual({ producido: 100, minutos: 120 });
  });
});
