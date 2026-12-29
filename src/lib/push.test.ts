import { describe, expect, it } from "vitest";
import { endpointValido, leerSuscripcion, notificacionMensaje, notificacionNota, notificacionPedido, recortar } from "./push";

const keys = { p256dh: "B".repeat(87), auth: "a".repeat(22) };

describe("suscripcion push", () => {
  it("acepta los servicios de los navegadores", () => {
    for (const e of [
      "https://fcm.googleapis.com/fcm/send/abc:def",
      "https://updates.push.services.mozilla.com/wpush/v2/x",
      "https://web.push.apple.com/QH",
      "https://wns2-bl2p.notify.windows.com/w/?token=x",
    ])
      expect(leerSuscripcion({ endpoint: e, keys })).toEqual({ endpoint: e, ...keys });
  });

  it("rechaza cualquier otra direccion", () => {
    for (const e of [
      "http://fcm.googleapis.com/x",
      "https://fcm.googleapis.com:8443/x",
      "https://a:b@fcm.googleapis.com/x",
      "https://fcm.googleapis.com.malo.com/x",
      "https://malofcm.googleapis.com/x",
      "https://push.apple.com.malo.com/x",
      "https://localhost/x",
      "https://169.254.169.254/x",
      "no es una url",
      null,
      `https://fcm.googleapis.com/${"x".repeat(2000)}`,
    ])
      expect(endpointValido(e)).toBe(false);
  });

  it("rechaza claves que no son", () => {
    const endpoint = "https://fcm.googleapis.com/x";
    expect(leerSuscripcion({ endpoint })).toBeNull();
    expect(leerSuscripcion({ endpoint, keys: { ...keys, auth: "corto" } })).toBeNull();
    expect(leerSuscripcion({ endpoint, keys: { ...keys, p256dh: "!".repeat(87) } })).toBeNull();
    expect(leerSuscripcion(null)).toBeNull();
  });
});

describe("textos y enlaces", () => {
  const oficina = { id: 1, permisos: ["ordenes.ver"] as const, sector: null };
  const impresor = { id: 2, permisos: ["produccion.tablet"] as const, sector: "impresion" as const };
  const ot = { id: 7, numero: "2026-12-007", etapas: [{ id: 70, sector: "extrusion" as const }, { id: 71, sector: "impresion" as const }] };

  it("recorta sin partir un emoji", () => {
    expect(recortar(" hola\n\n che ")).toBe("hola che");
    expect(recortar("😀".repeat(10), 5)).toBe("😀😀😀😀…");
  });

  it("mensaje: general o directo, y cada uno a su pantalla de chat", () => {
    expect(notificacionMensaje({ autor: "Ana", texto: "hola" }, 0, oficina)).toEqual({ titulo: "Ana en General", cuerpo: "hola", url: "/chat?con=0", tag: "chat-0" });
    expect(notificacionMensaje({ autor: "Ana", texto: "hola" }, 9, impresor)).toMatchObject({ titulo: "Ana", url: "/produccion/chat?con=9" });
  });

  it("pedido web: abre ese pedido", () => {
    const p = { id: 5, origen: "cotizador" as const, nombre: "Juan", empresa: null, resumen: "Camiseta 40x50", subtotal: 1000, cliente: null };
    expect(notificacionPedido(p)).toMatchObject({ titulo: "Nuevo pedido web #5", url: "/presupuestos/web#pedido-5" });
  });

  it("nota: la oficina abre la OT, la tablet su tarea, y nadie una OT que no puede ver", () => {
    const n = { autor: "Ana", texto: "ojo con el color" };
    expect(notificacionNota(ot, n, oficina)).toEqual({ titulo: "Nota en la OT 2026-12-007", cuerpo: "Ana: ojo con el color", url: "/ordenes/7#notas", tag: "ot-nota-7" });
    expect(notificacionNota(ot, n, impresor)?.url).toBe("/produccion/71#notas");
    expect(notificacionNota(ot, n, { ...impresor, sector: "confeccion" })).toBeNull();
    expect(notificacionNota(ot, n, { id: 3, permisos: ["presupuestos.ver"], sector: null })).toBeNull();
    expect(notificacionNota({ ...ot, etapas: [] }, n, { id: 4, permisos: ["ordenes.editar", "produccion.tablet"], sector: null })).toBeNull();
  });
});
