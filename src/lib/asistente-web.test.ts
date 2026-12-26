import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  HERRAMIENTAS_ASISTENTE,
  archivoAgente,
  leerEntradaHerramienta,
  leerOpciones,
  motivoRechazoPedido,
  pedidoAsistenteSchema,
  pesos,
  resultadoCotizacion,
  resumenConfirmacion,
} from "./asistente-web";
import { SLUGS_PRODUCTO_WEB, type CotizacionWeb } from "./cotizador-web";

const bolsa = { producto: "bolsas-tipo-camiseta", ancho: 40, largo: 50, espesor: "estandar", colores: 1, caras: 1, cantidad: 5000 };
const cot = (c: Partial<CotizacionWeb> = {}): CotizacionWeb =>
  ({ precio: 158.98, unidadVenta: "Unid", cantidad: 5000, subtotal: 794900, polimero: 273828.69, cantidadTirada: 2000, descripcion: "", entrada: {}, ...c }) as CotizacionWeb;

describe("definicion del agente", () => {
  it("el archivo de ant apply esta al dia (correr scripts/generar-agente-asistente.ts)", () => {
    expect(readFileSync("anthropic/agents/asistente-web.md", "utf8")).toBe(archivoAgente());
  });

  it("las herramientas ofrecen los mismos productos que el cotizador", () => {
    for (const h of HERRAMIENTAS_ASISTENTE) {
      if ("producto" in h.input_schema.properties) expect(h.input_schema.properties.producto.enum).toEqual([...SLUGS_PRODUCTO_WEB]);
    }
  });

  it("cotizar y los botones corren solos; dejar_pedido lo confirma el visitante", () => {
    expect(HERRAMIENTAS_ASISTENTE.map((h) => [h.name, h.permission_policy.type])).toEqual([
      ["cotizar", "always_allow"],
      ["dejar_pedido", "always_ask"],
      ["ofrecer_opciones", "always_allow"],
    ]);
  });
});

describe("leerOpciones", () => {
  it("acepta botones y saca los repetidos sin cambiar el orden", () => {
    expect(leerOpciones({ opciones: ["33x40 cm", "40x50 cm", "33x40 cm"], otra: "Otra medida" })).toEqual({
      ok: true,
      opciones: ["33x40 cm", "40x50 cm"],
      otra: "Otra medida",
    });
  });

  it("otra vacia es como si no viniera", () => {
    expect(leerOpciones({ opciones: [" Estándar "], otra: "  " })).toEqual({ ok: true, opciones: ["Estándar"] });
  });

  it("rechaza sin botones, demasiados o muy largos", () => {
    expect(leerOpciones({ opciones: [] }).ok).toBe(false);
    expect(leerOpciones({ opciones: Array.from({ length: 9 }, (_, i) => `Opción ${i}`) }).ok).toBe(false);
    expect(leerOpciones({ opciones: ["x".repeat(61)] }).ok).toBe(false);
    expect(leerOpciones({}).ok).toBe(false);
  });
});

describe("leerEntradaHerramienta", () => {
  it("acepta una bolsa como la del cotizador", () => {
    const r = leerEntradaHerramienta(bolsa, false);
    expect(r).toEqual({ ok: true, pedido: { ...bolsa, comentario: undefined } });
  });

  it("acepta numeros que vienen como texto", () => {
    const r = leerEntradaHerramienta({ ...bolsa, ancho: "40", cantidad: "5000" }, false);
    expect(r.ok && r.pedido.ancho === 40 && r.pedido.cantidad === 5000).toBe(true);
  });

  it("completa lo que fija el producto", () => {
    const lamina = leerEntradaHerramienta({ ...bolsa, producto: "laminas-separadoras", ancho: 99, largo: 99, colores: 3 }, false);
    expect(lamina.ok && [lamina.pedido.ancho, lamina.pedido.largo, lamina.pedido.colores]).toEqual([20, 25, 0]);
    const bobina = leerEntradaHerramienta({ ...bolsa, producto: "bobinas-tubo", largo: 50, cantidad: 300 }, false);
    expect(bobina.ok && bobina.pedido.largo).toBe(0);
    const consorcio = leerEntradaHerramienta({ ...bolsa, producto: "bolsas-de-consorcio", colores: 2, caras: 2 }, false);
    expect(consorcio.ok && [consorcio.pedido.colores, consorcio.pedido.caras]).toEqual([0, 1]);
  });

  it("sin impresion siempre es una cara", () => {
    const r = leerEntradaHerramienta({ ...bolsa, colores: 0, caras: 2 }, false);
    expect(r.ok && r.pedido.caras).toBe(1);
  });

  it("explica lo que esta mal", () => {
    expect(leerEntradaHerramienta({ ...bolsa, producto: "bolsas-de-papel" }, false)).toMatchObject({ ok: false });
    expect(leerEntradaHerramienta({ ...bolsa, largo: 2 }, false)).toEqual({ ok: false, error: "largo: El largo es como mínimo 5 cm." });
    expect(leerEntradaHerramienta({ ...bolsa, cantidad: 10.5 }, false)).toEqual({ ok: false, error: "cantidad: La cantidad va sin decimales." });
    expect(leerEntradaHerramienta(null, false)).toMatchObject({ ok: false });
  });

  it("para dejar el pedido pide nombre y telefono", () => {
    expect(leerEntradaHerramienta(bolsa, true)).toMatchObject({ ok: false, error: "nombre: Escribí tu nombre." });
    expect(leerEntradaHerramienta({ ...bolsa, nombre: "Ana Pérez", telefono: "123" }, true)).toMatchObject({ ok: false });
    const r = leerEntradaHerramienta({ ...bolsa, nombre: "Ana Pérez", telefono: "11 5555-1234", email: "", empresa: "Kiosco Ana" }, true);
    expect(r.ok && r.pedido.contacto).toEqual({ nombre: "Ana Pérez", telefono: "11 5555-1234", empresa: "Kiosco Ana", email: undefined, cuit: undefined });
  });
});

describe("resultados", () => {
  it("le da al agente los importes ya formateados", () => {
    const r = leerEntradaHerramienta(bolsa, false);
    if (!r.ok) throw new Error(r.error);
    const json = JSON.parse(resultadoCotizacion(r.pedido, cot()));
    expect(json.precio).toBe("$ 158,98 por unidad + IVA");
    expect(json.subtotal).toBe("$ 794.900,00 + IVA por 5.000 unidades");
    expect(json.polimero).toMatch(/^\$ 273\.828,69 \+ IVA/);
    expect(json.pedido_chico).toBe(false);
    expect(JSON.parse(resultadoCotizacion(r.pedido, cot({ cantidadTirada: 8000 }))).pedido_chico).toBe(true);
    expect(JSON.parse(resultadoCotizacion(r.pedido, cot({ polimero: 0 }))).polimero).toBe("no lleva (sin impresión)");
  });

  it("las bobinas van por kilo", () => {
    const r = leerEntradaHerramienta({ ...bolsa, producto: "bobinas-tubo", cantidad: 300 }, false);
    if (!r.ok) throw new Error(r.error);
    expect(JSON.parse(resultadoCotizacion(r.pedido, cot({ precio: 4500, cantidad: 300, subtotal: 1350000 }))).precio).toBe("$ 4.500,00 por kg + IVA");
  });

  it("arma el resumen que confirma el visitante", () => {
    const r = leerEntradaHerramienta({ ...bolsa, nombre: "Ana Pérez", telefono: "11 5555-1234" }, true);
    if (!r.ok) throw new Error(r.error);
    expect(resumenConfirmacion(r.pedido, cot())).toMatchObject({ nombre: "Ana Pérez", telefono: "11 5555-1234", precio: "$ 158,98 por unidad + IVA" });
  });

  it("formatea pesos con espacio comun", () => {
    expect(pesos(1234.5)).toBe("$ 1.234,50");
  });

  it("el rechazo lleva lo que escribio el visitante", () => {
    expect(motivoRechazoPedido("mejor 10.000")).toContain("«mejor 10.000»");
    expect(motivoRechazoPedido()).toContain("Corregir");
  });
});

describe("pedidoAsistenteSchema", () => {
  const token = "a".repeat(32);
  it("acepta un mensaje o una confirmacion", () => {
    expect(pedidoAsistenteSchema.safeParse({ mensaje: "Hola" }).success).toBe(true);
    expect(pedidoAsistenteSchema.safeParse({ conversacion: token, confirmar: { evento: "sevt_01abc", aceptar: true } }).success).toBe(true);
  });
  it("rechaza vacio, las dos cosas juntas, confirmar sin charla y mensajes largos", () => {
    expect(pedidoAsistenteSchema.safeParse({}).success).toBe(false);
    expect(pedidoAsistenteSchema.safeParse({ mensaje: "  " }).success).toBe(false);
    expect(pedidoAsistenteSchema.safeParse({ conversacion: token, mensaje: "x", confirmar: { evento: "sevt_1", aceptar: true } }).success).toBe(false);
    expect(pedidoAsistenteSchema.safeParse({ confirmar: { evento: "sevt_1", aceptar: true } }).success).toBe(false);
    expect(pedidoAsistenteSchema.safeParse({ mensaje: "x".repeat(1001) }).success).toBe(false);
    expect(pedidoAsistenteSchema.safeParse({ conversacion: "corto", mensaje: "x" }).success).toBe(false);
    expect(pedidoAsistenteSchema.safeParse({ conversacion: token, confirmar: { evento: "toolu_1", aceptar: true } }).success).toBe(false);
  });
});
