import { describe, expect, it } from "vitest";
import {
  MAX_TEXTO_CHAT,
  actualizarMensajes,
  agruparReacciones,
  conReacciones,
  cuantosEnLinea,
  esReaccionValida,
  duracionLegible,
  estaEnLinea,
  formatoGrabacion,
  mimeDeVoz,
  leerIdChat,
  limpiarTextoChat,
  ordenarConversaciones,
  porAvisar,
  primerNombre,
  tamanoLegible,
  textoDeMensaje,
  textoEscribiendo,
  textoPresencia,
  totalSinLeer,
  ultimoIdDe,
  unirMensajes,
  type ConversacionChat,
  type MensajeChat,
} from "./chat";

const msj = (id: number, autorId = 2): MensajeChat => ({ id, autorId, autor: "Ana", texto: `m${id}`, creadoEn: "2026-12-28T12:00:00.000Z", archivo: null, reacciones: [] });
const conv = (con: number, nombre: string, sinLeer = 0, ultimo: MensajeChat | null = null): ConversacionChat => ({
  con,
  nombre,
  detalle: "",
  activo: true,
  sinLeer,
  ultimo,
  vistoEn: null,
});

describe("chat", () => {
  it("lee ids y rechaza lo que no lo es", () => {
    expect([leerIdChat("0"), leerIdChat("12"), leerIdChat(7)]).toEqual([0, 12, 7]);
    for (const v of ["", "-1", "1.5", "a", "9999999999", 1.5, -1, null, undefined, {}]) expect(leerIdChat(v)).toBeNull();
  });

  it("limpia el texto y rechaza vacios y largos", () => {
    expect(limpiarTextoChat("  hola\r\nche\u0000 ")).toBe("hola\nche");
    expect(limpiarTextoChat("   ")).toBeNull();
    expect(limpiarTextoChat(3)).toBeNull();
    expect(limpiarTextoChat("a".repeat(MAX_TEXTO_CHAT))).toHaveLength(MAX_TEXTO_CHAT);
    expect(limpiarTextoChat("a".repeat(MAX_TEXTO_CHAT + 1))).toBeNull();
  });

  it("une mensajes sin repetir, aunque uno mas viejo llegue tarde", () => {
    const actuales = [msj(1), msj(3)];
    expect(unirMensajes(actuales, [msj(2), msj(3), msj(4)]).map((m) => m.id)).toEqual([1, 2, 3, 4]);
    expect(unirMensajes(actuales, [msj(3)])).toBe(actuales);
  });

  it("si llego mas de una pagina empieza de nuevo, sin dejar huecos", () => {
    expect(actualizarMensajes(null, { mensajes: [msj(1)], hayMas: false, leidos: [], escribiendo: [] })).toEqual({ mensajes: [msj(1)], reinicio: true });
    expect(actualizarMensajes([msj(1)], { mensajes: [msj(1), msj(2)], hayMas: true, leidos: [], escribiendo: [] })).toEqual({ mensajes: [msj(1), msj(2)], reinicio: false });
    expect(actualizarMensajes([msj(1)], { mensajes: [msj(8), msj(9)], hayMas: true, leidos: [], escribiendo: [] })).toEqual({ mensajes: [msj(8), msj(9)], reinicio: true });
    expect(actualizarMensajes([msj(1)], { mensajes: [msj(8)], hayMas: false, leidos: [], escribiendo: [] }).mensajes.map((m) => m.id)).toEqual([1, 8]);
  });

  it("ordena: general, recientes y despues por nombre", () => {
    const l = [conv(5, "Zoe"), conv(4, "Beto"), conv(3, "Ana", 0, msj(2)), conv(0, "General"), conv(2, "Caro", 0, msj(9))];
    expect(ordenarConversaciones(l).map((c) => c.con)).toEqual([0, 2, 3, 4, 5]);
  });

  it("avisa solo lo nuevo, ajeno y que no esta abierto", () => {
    const r = { yo: 1, ahora: "2026-12-28T12:00:00.000Z", conversaciones: [conv(0, "General", 2, msj(10)), conv(2, "Ana", 1, msj(8)), conv(3, "Beto", 1, msj(12, 1)), conv(4, "Caro", 0, msj(11))] };
    expect(porAvisar(r, 0, null).map((c) => c.con)).toEqual([0, 2]);
    expect(porAvisar(r, 8, null).map((c) => c.con)).toEqual([0]);
    expect(porAvisar(r, 0, 0).map((c) => c.con)).toEqual([2]);
    expect(totalSinLeer(r.conversaciones)).toBe(4);
    expect(ultimoIdDe(r)).toBe(12);
    expect(ultimoIdDe({ yo: 1, ahora: "2026-12-28T12:00:00.000Z", conversaciones: [] })).toBe(0);
  });

  it("en linea y ultima vez visto", () => {
    const ahora = "2026-12-28T18:00:00.000Z"; // 15:00 en la fabrica
    expect(estaEnLinea("2026-12-28T17:59:45.000Z", ahora)).toBe(true);
    expect(estaEnLinea(null, ahora)).toBe(false);
    expect(textoPresencia("2026-12-28T17:59:45.000Z", ahora)).toBe("En línea");
    expect(textoPresencia("2026-12-28T17:55:00.000Z", ahora)).toBe("Visto hace 5 min");
    expect(textoPresencia("2026-12-28T12:05:00.000Z", ahora)).toBe("Visto hoy a las 09:05");
    expect(textoPresencia("2026-12-28T02:30:00.000Z", ahora)).toBe("Visto ayer a las 23:30");
    expect(textoPresencia("2026-12-20T15:00:00.000Z", ahora)).toBe("Visto el 20/12");
    expect(textoPresencia(null, ahora)).toBe("");
  });

  it("cuenta a los otros que estan en linea, sin la sala ni los dados de baja", () => {
    const ahora = "2026-12-28T18:00:00.000Z";
    const r = {
      yo: 1,
      ahora,
      conversaciones: [
        { ...conv(0, "General"), vistoEn: ahora },
        { ...conv(2, "Ana"), vistoEn: "2026-12-28T17:59:50.000Z" },
        { ...conv(3, "Beto"), vistoEn: "2026-12-28T17:30:00.000Z" },
        { ...conv(4, "Caro"), activo: false, vistoEn: ahora },
      ],
    };
    expect(cuantosEnLinea(r)).toBe(1);
  });

  it("escribiendo: en un directo solo la palabra, en General quienes", () => {
    expect(textoEscribiendo([], false)).toBe("");
    expect(textoEscribiendo(["Meert, Natacha"], false)).toBe("escribiendo…");
    expect(textoEscribiendo(["Meert, Natacha"], true)).toBe("Natacha está escribiendo…");
    expect(textoEscribiendo(["Meert, Natacha", "Gelpi, Delfina"], true)).toBe("Natacha y Delfina están escribiendo…");
    expect(textoEscribiendo(["a", "b", "c"], true)).toBe("3 personas están escribiendo…");
    expect(primerNombre("operario-1")).toBe("operario-1");
  });

  it("un mensaje que es solo un archivo se muestra con su nombre", () => {
    const archivo = { id: 1, nombre: "plano.pdf", mime: "application/pdf", tamano: 2048 };
    expect(textoDeMensaje({ texto: "", archivo })).toBe("📎 plano.pdf");
    expect(textoDeMensaje({ texto: "mirá", archivo })).toBe("mirá");
    expect(tamanoLegible(2048)).toBe("2 KB");
    expect(tamanoLegible(3 * 1024 * 1024 + 300_000)).toBe("3,3 MB");
  });

  it("notas de voz: tipo por el contenido, formato de grabacion y duracion", () => {
    expect(mimeDeVoz(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1]))).toBe("audio/webm");
    expect(mimeDeVoz(new Uint8Array([0x4f, 0x67, 0x67, 0x53, 0]))).toBe("audio/ogg");
    expect(mimeDeVoz(new Uint8Array([0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x4d]))).toBe("audio/mp4");
    expect(mimeDeVoz(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]))).toBeNull();
    expect(formatoGrabacion((t) => t.startsWith("audio/webm"))).toBe("audio/webm;codecs=opus");
    expect(formatoGrabacion(() => true)).toBe("audio/mp4");
    expect(formatoGrabacion(() => false)).toBeUndefined();
    expect(duracionLegible(7)).toBe("0:07");
    expect(duracionLegible(75.9)).toBe("1:15");
    expect(textoDeMensaje({ texto: "", archivo: { id: 1, nombre: "nota-de-voz.m4a", mime: "audio/mp4", tamano: 9 } })).toBe("🎤 Nota de voz");
  });

  it("reacciones: se agrupan por emoji, marcan la mia y la conversacion toma los cambios", () => {
    const r = [
      { emoji: "😂", usuarioId: 3, nombre: "Gelpi, Delfina" },
      { emoji: "👍", usuarioId: 1, nombre: "Gigliotti, Lucas" },
      { emoji: "👍", usuarioId: 2, nombre: "Meert, Natacha" },
    ];
    expect(agruparReacciones(r, 1)).toEqual([
      { emoji: "👍", cantidad: 2, mia: true, nombres: ["Vos", "Natacha"] },
      { emoji: "😂", cantidad: 1, mia: false, nombres: ["Delfina"] },
    ]);
    expect(esReaccionValida("👍")).toBe(true);
    expect(esReaccionValida("💩")).toBe(false);
    const lista = [msj(1), msj(2)];
    expect(unirMensajes(lista, [msj(1), msj(2)])).toBe(lista);
    const conUna = unirMensajes(lista, [{ ...msj(2), reacciones: [r[0]] }]);
    expect(conUna[1].reacciones).toEqual([r[0]]);
    expect(conReacciones(lista, 1, [r[1]])[0].reacciones).toEqual([r[1]]);
  });
});
