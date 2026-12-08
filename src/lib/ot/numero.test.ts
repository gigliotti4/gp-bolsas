import { describe, expect, it } from "vitest";
import { fechaEntregaDefecto, fechaIso } from "./formato";
import { prefijoMes, siguienteNumero } from "./numero";

describe("prefijoMes", () => {
  it("usa el mes de Buenos Aires, no el UTC", () => {
    // 02:30 UTC del 1 de enero son las 23:30 del 31 de diciembre en Buenos Aires.
    expect(prefijoMes(new Date("2027-01-01T02:30:00Z"))).toBe("2026-12");
    expect(prefijoMes(new Date("2026-12-01T03:00:00Z"))).toBe("2026-12");
    expect(prefijoMes(new Date("2026-12-15T15:00:00Z"))).toBe("2026-12");
  });
});

describe("siguienteNumero", () => {
  it("arranca en 001 y sigue al ultimo", () => {
    expect(siguienteNumero("2026-12", null)).toBe("2026-12-001");
    expect(siguienteNumero("2026-12", "2026-12-007")).toBe("2026-12-008");
    expect(siguienteNumero("2026-12", "2026-12-099")).toBe("2026-12-100");
  });
});

describe("fechas", () => {
  it("fechaIso en zona de la fabrica", () => {
    expect(fechaIso(new Date("2027-01-01T02:30:00Z"))).toBe("2026-12-31");
  });
  it("fecha de entrega = hoy + 15 dias", () => {
    expect(fechaEntregaDefecto(new Date("2026-12-07T15:00:00Z"))).toBe("2026-12-22");
  });
});
