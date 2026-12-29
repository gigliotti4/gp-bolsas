import { describe, expect, it } from "vitest";
import { conciliarSchema, diasVencida, motivoNoConciliar, resumenConciliacion, type Conciliacion } from "./conciliar";

const base: Conciliacion = { id: 1, decision: "vigente", fechaEntrega: "", estadoAdmin: null, nota: "" };

describe("conciliar OT vencidas", () => {
  it("valida la decision, la fecha y el estado de administracion", () => {
    expect(conciliarSchema.safeParse(base).success).toBe(true);
    expect(conciliarSchema.safeParse({ ...base, decision: "" }).success).toBe(false);
    expect(conciliarSchema.safeParse({ ...base, fechaEntrega: "2027-02-30" }).success).toBe(false);
    expect(conciliarSchema.safeParse({ ...base, estadoAdmin: "cualquiera" }).success).toBe(false);
  });

  it("no cierra una OT que se esta trabajando, pero si deja decir que sigue", () => {
    const etapas = [{ estado: "terminada" as const, tramoAbierto: false }, { estado: "en_curso" as const, tramoAbierto: true }];
    expect(motivoNoConciliar("terminada", etapas)).toContain("terminá la etapa");
    expect(motivoNoConciliar("cancelada", etapas)).toContain("pausá la etapa");
    expect(motivoNoConciliar("vigente", etapas)).toBeNull();
    expect(motivoNoConciliar("terminada", [{ estado: "en_curso", tramoAbierto: false }])).toBeNull();
  });

  it("el historial dice que se decidio y que quedo sin cargar", () => {
    expect(resumenConciliacion({ ...base, fechaEntrega: "2027-01-15" }, "2026-08-10", [])).toBe(
      "Revisó la OT vencida: sigue vigente; nueva entrega 15/01/2027 (era 10/08/2026)",
    );
    expect(resumenConciliacion({ ...base, decision: "terminada", estadoAdmin: "finalizado", nota: "Remito 4521" }, "2026-08-10", ["Confección"])).toBe(
      "Revisó la OT vencida: ya estaba hecha, pasó a Finalizado; se dieron por terminadas sin cargar lo producido: Confección. Remito 4521",
    );
    expect(resumenConciliacion({ ...base, decision: "cancelada" }, "2026-08-10", [])).toBe("Revisó la OT vencida: la canceló");
  });

  it("cuenta los dias de atraso", () => {
    expect(diasVencida("2026-12-25", "2026-12-29")).toBe(4);
  });
});
