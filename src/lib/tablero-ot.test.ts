import { describe, expect, it } from "vitest";
import { calcularOt } from "./ot/calculo";
import { datosVacios, type OtDatos } from "./ot/input";
import {
  columnaAdministracion,
  columnaElegible,
  columnaVisible,
  sePuedeArrastrarDesde,
  columnaConfeccion,
  columnaExtrusion,
  columnaImpresion,
  columnasDe,
  coincideBusqueda,
  descripcionTarjeta,
  numeroCorto,
  sectorActual,
  TABLEROS,
} from "./tablero-ot";

function ot(cambios: { extrusion?: Partial<OtDatos["extrusion"]>; impresion?: Partial<OtDatos["impresion"]>; confeccion?: Partial<OtDatos["confeccion"]>; embalaje?: Partial<OtDatos["embalaje"]> }): OtDatos {
  const d = datosVacios();
  return {
    ...d,
    extrusion: { ...d.extrusion, medida: 35, micronaje: 100, metros: 3000, material: "B/D", color: "Cristal", bobinaTipo: "Tubo", ...cambios.extrusion },
    impresion: { ...d.impresion, ...cambios.impresion },
    confeccion: { ...d.confeccion, ...cambios.confeccion },
    embalaje: { ...d.embalaje, ...cambios.embalaje },
  };
}

describe("columnas de extrusion (como en Asana)", () => {
  it("Ferva tubo cristal 35x50 va en B/D Cristal 05 a 40", () => {
    expect(columnaExtrusion(ot({}), false)).toBe("bd-cristal-chico");
  });
  it("una lamina de 54 cm va en 40 a 70; 40 justo tambien, y 39 en 05 a 40", () => {
    expect(columnaExtrusion(ot({ extrusion: { medida: 54, bobinaTipo: "Lamina" } }), false)).toBe("bd-cristal-grande");
    expect(columnaExtrusion(ot({ extrusion: { medida: 40, color: "Blanco" } }), false)).toBe("bd-color-grande");
    expect(columnaExtrusion(ot({ extrusion: { medida: 39, color: "Blanco" } }), false)).toBe("bd-color-chico");
  });
  it("blanco, negro o color van en B/D Color; natural cuenta como cristal", () => {
    expect(columnaExtrusion(ot({ extrusion: { medida: 50, color: "Negro" } }), false)).toBe("bd-color-grande");
    expect(columnaExtrusion(ot({ extrusion: { color: "Natural" } }), false)).toBe("bd-cristal-chico");
  });
  it("alta densidad: natural o color; reciclado y polipropileno aparte", () => {
    expect(columnaExtrusion(ot({ extrusion: { material: "A/D", color: "Natural" } }), false)).toBe("ad-natural");
    expect(columnaExtrusion(ot({ extrusion: { material: "A/D", color: "Blanco" } }), false)).toBe("ad-color");
    expect(columnaExtrusion(ot({ extrusion: { material: "B/D Rec", color: "Negro" } }), false)).toBe("bd-rec");
    expect(columnaExtrusion(ot({ extrusion: { material: "P/P" } }), false)).toBe("pp");
  });
  it("lo que extruye un tercero va en terceros", () => {
    expect(columnaExtrusion(ot({}), true)).toBe("terceros");
  });
});

describe("columnas de impresion y confeccion", () => {
  it("impresion por cantidad de colores, y en pausa si esta parada", () => {
    expect(columnaImpresion(ot({ impresion: { colores: 3 } }), "en_curso")).toBe("c3");
    expect(columnaImpresion(ot({ impresion: { colores: 3 } }), "pausada")).toBe("pausa");
  });
  it("confeccion por tipo", () => {
    expect(columnaConfeccion(ot({ confeccion: { tipo: "Lateral" } }))).toBe("lateral");
    expect(columnaConfeccion(ot({ confeccion: { tipo: "Camiseta" } }))).toBe("troquel");
    expect(columnaConfeccion(ot({ confeccion: { tipo: "Troquelado" } }))).toBe("troquel");
    expect(columnaConfeccion(ot({ confeccion: { tipo: "Fondo Sin Soldar" } }))).toBe("fondo");
  });
  it("cada columna que se calcula existe en su tablero", () => {
    const ids = (t: (typeof TABLEROS)[number]) => columnasDe(t).map((c) => c.id);
    expect(ids("extrusion")).toEqual(expect.arrayContaining(["pendiente", "bd-cristal-chico", "bd-color-grande", "ad-natural", "ad-color", "bd-rec", "pp", "terceros"]));
    expect(ids("impresion")).toEqual(expect.arrayContaining(["c1", "c6", "pausa"]));
    expect(ids("confeccion")).toEqual(["fondo", "lateral", "troquel"]);
  });
});

describe("administracion", () => {
  it("una OT terminada sin estado cae en Terminado en produccion", () => {
    expect(columnaAdministracion(null)).toBe("terminado");
    expect(columnaAdministracion("cualquiera")).toBe("terminado");
    expect(columnaAdministracion("facturado")).toBe("facturado");
  });
});

describe("sector actual", () => {
  it("es el de la primera etapa sin terminar", () => {
    const etapas = [
      { sector: "confeccion" as const, estado: "pendiente" as const, orden: 3 },
      { sector: "extrusion" as const, estado: "terminada" as const, orden: 1 },
      { sector: "impresion" as const, estado: "pausada" as const, orden: 2 },
    ];
    expect(sectorActual(etapas)).toBe("impresion");
    expect(sectorActual(etapas.map((e) => ({ ...e, estado: "terminada" as const })))).toBeNull();
  });
});

describe("tarjeta", () => {
  it("describe la OT como en Asana", () => {
    const d = ot({ impresion: { colores: 3, cilindro: 50 }, confeccion: { tipo: "Fondo" } });
    expect(descripcionTarjeta(d, calcularOt(d))).toBe("Bs Tubo Cristal B/D de 35x50/100mic - Imp 3c");
    const bob = ot({ extrusion: { medida: 54, micronaje: 70, bobinaTipo: "Lamina" }, impresion: { colores: 3, caras: 2 }, embalaje: { tipo: "Bob" } });
    expect(descripcionTarjeta(bob, calcularOt(bob))).toBe("Bob Lamina Cristal B/D film 54/70mic - Imp 3c/3c");
    // 12-044: se extruye a 57 y queda en 54.
    const lamina = ot({ extrusion: { medida: 57, micronaje: 70, bobinaTipo: "Lamina" }, impresion: { colores: 3 }, embalaje: { tipo: "Bob" } });
    const trabajo = "Bob Lamina Cristal B/D de 54/70mic -- Imp 3C/1C - 1/2 - OC: 52270";
    expect(descripcionTarjeta(lamina, calcularOt(lamina), trabajo)).toBe("Bob Lamina Cristal B/D film 57/70mic, final 54 cm - Imp 3c");
    expect(descripcionTarjeta(lamina, calcularOt(lamina), "52338")).toBe("Bob Lamina Cristal B/D film 57/70mic - Imp 3c");
    const fuelle = ot({ extrusion: { bobinaTipo: "8", color: "Color", colorDetalle: "Rosa" } });
    expect(descripcionTarjeta(fuelle, calcularOt(fuelle))).toMatch(/^Bs F8 Rosa B\/D de /);
  });
  it("numero corto y busqueda sin tildes", () => {
    expect(numeroCorto("2026-12-067")).toBe("12-067");
    expect(coincideBusqueda("confeccion", ["Bolsa de Confección"])).toBe(true);
    expect(coincideBusqueda("ferva", ["12-067", "ADHEPLAST"])).toBe(false);
    expect(coincideBusqueda("  ", ["x"])).toBe(true);
  });
});

describe("columna elegida a mano", () => {
  it("la elegida manda sobre la automatica", () => {
    expect(columnaVisible("extrusion", "bd-cristal-chico", "terceros")).toBe("terceros");
    expect(columnaVisible("extrusion", "bd-cristal-chico", null)).toBe("bd-cristal-chico");
  });
  it("una eleccion que no es de ese tablero no cuenta", () => {
    expect(columnaVisible("confeccion", "fondo", "terceros")).toBe("fondo");
  });
  it("pendiente y en pausa salen del estado: mandan sobre la elegida y no se eligen", () => {
    expect(columnaVisible("impresion", "pausa", "c1")).toBe("pausa");
    expect(columnaVisible("extrusion", "pendiente", "terceros")).toBe("pendiente");
    expect(columnaVisible("impresion", "c3", "pausa")).toBe("c3");
    expect(columnaElegible("extrusion", "pendiente")).toBe(false);
    expect(columnaElegible("impresion", "pausa")).toBe(false);
    expect(columnaElegible("confeccion", "lateral")).toBe(true);
  });
  it("desde pendiente o en pausa no se arrastra; en Administracion, desde cualquiera", () => {
    expect(sePuedeArrastrarDesde("extrusion", "pendiente")).toBe(false);
    expect(sePuedeArrastrarDesde("impresion", "c2")).toBe(true);
    expect(sePuedeArrastrarDesde("administracion", "terminado")).toBe(true);
  });
});

describe("impresion de terceros", () => {
  it("va en su columna si la maquina impresora dice Terceros", () => {
    expect(columnaImpresion(ot({ impresion: { colores: 4, maquina: "Terceros (Sarratea)" } }), "pendiente")).toBe("terceros");
    expect(columnaImpresion(ot({ impresion: { colores: 4, maquina: "Impresora 2" } }), "pendiente")).toBe("c4");
    expect(columnaImpresion(ot({ impresion: { colores: 4, maquina: "terceros" } }), "pausada")).toBe("pausa");
    expect(columnasDe("impresion").map((c) => c.id)).toContain("terceros");
  });
});
