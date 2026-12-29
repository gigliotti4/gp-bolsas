import { describe, expect, it } from "vitest";
import { cierreDelDia, cierreSchema, medicionSchema, META_EXTRUSION_KG_MES, metaSchema, metaVigente, textoCierre, type Cierre } from "./calendario";

const navidad: Cierre = { desde: "2026-12-25", hasta: "2026-12-25", maquinaId: null, motivo: "feriado", detalle: "Navidad" };
const service: Cierre = { desde: "2026-12-14", hasta: "2026-12-16", maquinaId: 3, motivo: "mantenimiento", detalle: null };

describe("cierreDelDia", () => {
  it("los de la planta alcanzan a todas las maquinas y los de una, solo a esa", () => {
    expect(cierreDelDia([navidad, service], "2026-12-25", 1)).toBe(navidad);
    expect(cierreDelDia([navidad, service], "2026-12-25")).toBe(navidad);
    expect(cierreDelDia([navidad, service], "2026-12-16", 3)).toBe(service);
    expect(cierreDelDia([navidad, service], "2026-12-16", 1)).toBeNull();
    expect(cierreDelDia([navidad, service], "2026-12-16")).toBeNull();
    expect(cierreDelDia([navidad, service], "2026-12-17", 3)).toBeNull();
  });
  it("se nombra con el detalle o el motivo", () => {
    expect(textoCierre(navidad)).toBe("Navidad");
    expect(textoCierre(service)).toBe("Mantenimiento");
  });
});

describe("metaVigente", () => {
  const metas = [{ mes: "2027-03", kg: 15_000 }, { mes: "2027-01", kg: 13_000 }];
  it("vale desde su mes hasta la siguiente; antes, la de siempre", () => {
    expect(metaVigente(metas, "2026-12-31")).toBe(META_EXTRUSION_KG_MES);
    expect(metaVigente(metas, "2027-02-10")).toBe(13_000);
    expect(metaVigente(metas, "2027-03-01")).toBe(15_000);
  });
});

describe("validacion", () => {
  const base = { desde: "2026-12-25", hasta: "", maquinaId: null, motivo: "feriado", detalle: " Navidad " };
  it("sin fecha de fin es un solo dia", () => {
    expect(cierreSchema.parse(base)).toEqual(navidad);
  });
  it("rechaza fechas invertidas o inexistentes, y el mantenimiento sin maquina", () => {
    expect(cierreSchema.safeParse({ ...base, hasta: "2026-12-24" }).success).toBe(false);
    expect(cierreSchema.safeParse({ ...base, desde: "2026-02-30" }).success).toBe(false);
    expect(cierreSchema.safeParse({ ...base, hasta: "2028-12-25" }).success).toBe(false);
    expect(cierreSchema.safeParse({ ...base, motivo: "mantenimiento" }).success).toBe(false);
    expect(cierreSchema.safeParse({ ...base, motivo: "mantenimiento", maquinaId: 3 }).success).toBe(true);
  });
  it("la meta es positiva y el inicio de medicion es optativo", () => {
    expect(metaSchema.safeParse({ mes: "2027-01", kg: 0 }).success).toBe(false);
    expect(metaSchema.safeParse({ mes: "2027-13", kg: 10 }).success).toBe(false);
    expect(metaSchema.safeParse({ mes: "2027-01", kg: 14_000 }).success).toBe(true);
    expect(medicionSchema.parse("")).toBeNull();
    expect(medicionSchema.parse("2027-01-04")).toBe("2027-01-04");
  });
});
