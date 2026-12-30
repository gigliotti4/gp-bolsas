import { describe, expect, it } from "vitest";
import {
  CONDICION_WEB,
  CON_FACTURA_WEB,
  condicionDePedido,
  MARGEN_WEB,
  PRODUCTOS_WEB,
  SLUGS_PRODUCTO_WEB,
  cotizarPedido,
  redondeoComercial,
  entradaDesdePedido,
  pedidoWebSchema,
  resumenPedido,
  type PedidoWeb,
} from "./cotizador-web";
import { calcularItem, precioVenta } from "./pricing/engine";
import { PARAMETROS_USD_DEFECTO, tarifasDesdeUsd } from "./pricing/tarifas";

const tarifas = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1645);

const base: PedidoWeb = {
  producto: "bolsas-tipo-rinon",
  ancho: 40,
  largo: 50,
  espesor: "estandar",
  colores: 1,
  caras: 1,
  cantidad: 5000,
};

describe("cotizador web", () => {
  it("cotiza como las planillas: 30 dias sin factura (calculado con el Excel, dolar 1655)", () => {
    const t = tarifasDesdeUsd(PARAMETROS_USD_DEFECTO, 1655);
    const lisa = { ...base, colores: 0 };
    expect(cotizarPedido({ ...lisa, producto: "bolsas-de-fondo", ancho: 20, largo: 30 }, t).precio).toBe(73.06);
    expect(cotizarPedido({ ...lisa, producto: "bolsas-ecommerce", ancho: 35, largo: 45 }, t).precio).toBe(275.35);
    expect(cotizarPedido({ ...lisa, producto: "bolsas-de-consorcio", ancho: 80, largo: 110 }, t).precio).toBe(674.66);
    expect(cotizarPedido({ ...lisa, producto: "laminas-separadoras", ancho: 20, largo: 25 }, t).precio).toBe(25.37);
  });

  it("un pedido de antes del cambio sigue de contado y con factura", () => {
    expect(condicionDePedido({})).toEqual({ condicion: "Contado", conFactura: true });
    expect(condicionDePedido({ condicion: CONDICION_WEB, conFactura: CON_FACTURA_WEB })).toEqual({ condicion: "30 dias", conFactura: false });
  });

  it("cotiza todos los productos del sitio con precio positivo", () => {
    for (const producto of SLUGS_PRODUCTO_WEB) {
      const c = cotizarPedido({ ...base, producto }, tarifas);
      expect(c.precio, producto).toBeGreaterThan(0);
      expect(c.subtotal).toBeCloseTo(c.precio * c.cantidad, 1);
    }
  });

  it("el minimo de produccion es 1000 m de film dividido lo que ocupa cada bolsa, redondeado", () => {
    const fondo = { ...base, producto: "bolsas-de-fondo" as const, ancho: 20, largo: 30, colores: 0 };
    // 1000 m / 0,30 m = 3333 bolsas: se dicen 3500, pero 3333 ya alcanza.
    expect(cotizarPedido({ ...fondo, cantidad: 3333 }, tarifas)).toMatchObject({ cantidadTirada: 3500, debajoDelMinimo: false });
    expect(cotizarPedido({ ...fondo, cantidad: 3332 }, tarifas).debajoDelMinimo).toBe(true);
    expect(cotizarPedido({ ...fondo, largo: 40 }, tarifas).cantidadTirada).toBe(2500);
    // En la lateral el film corre a lo ancho: 1000 m / 0,20 m = 5000.
    expect(cotizarPedido({ ...fondo, producto: "bolsas-laterales" }, tarifas).cantidadTirada).toBe(5000);
    expect([3333, 10_000, 10_001, 50_001].map(redondeoComercial)).toEqual([3500, 10_000, 11_000, 55_000]);
    // Las bobinas, en kilos enteros.
    expect(Number.isInteger(cotizarPedido({ ...fondo, producto: "bobinas-tubo", largo: 0, cantidad: 100 }, tarifas).cantidadTirada)).toBe(true);
  });

  it("usa el motor del presupuesto: contado, con factura y el margen web", () => {
    const entrada = entradaDesdePedido(base);
    expect(entrada).toMatchObject({ material: "A/D", micrones: 60, tipo: "Ab 1 Lado", perforacion: "Riñon", margen: MARGEN_WEB });
    // Bolsa lateral: el motor recibe alto (ancho del film) x ancho de la bolsa.
    expect([entrada.ancho, entrada.largo]).toEqual([50, 40]);
    const r = calcularItem(entrada, tarifas, { conFactura: CON_FACTURA_WEB });
    expect(cotizarPedido(base, tarifas).precio).toBeCloseTo(precioVenta(r, "Unid", CONDICION_WEB), 2);
  });

  it("mas espesor o mas colores cuesta mas", () => {
    const estandar = cotizarPedido(base, tarifas).precio;
    expect(cotizarPedido({ ...base, espesor: "reforzada" }, tarifas).precio).toBeGreaterThan(estandar);
    expect(cotizarPedido({ ...base, colores: 3 }, tarifas).precio).toBeGreaterThan(estandar);
  });

  it("las bolsas de tubo o con fondo respetan ancho x largo", () => {
    const camiseta = entradaDesdePedido({ ...base, producto: "bolsas-tipo-camiseta" });
    const fuelle = entradaDesdePedido({ ...base, producto: "bolsas-rinon-con-fuelle" });
    expect([camiseta.ancho, camiseta.largo, fuelle.ancho, fuelle.largo]).toEqual([40, 50, 40, 50]);
  });

  it("los productos sin impresion ignoran los colores y no cobran polimero", () => {
    const c = cotizarPedido({ ...base, producto: "bolsas-de-consorcio", ancho: 60, largo: 90, colores: 4, caras: 2 }, tarifas);
    expect(c.entrada.colores).toBe(0);
    expect(c.polimero).toBe(0);
    expect(cotizarPedido({ ...base, colores: 2 }, tarifas).polimero).toBeGreaterThan(0);
  });

  it("las frases genericas vienen impresas a 1 color y 1 cara", () => {
    const e = entradaDesdePedido({ ...base, producto: "bolsas-ecommerce-con-frases", colores: 0 });
    expect([e.colores, e.caras, e.pega, e.solapa]).toEqual([1, 1, "Inviolable", true]);
  });

  it("las laminas separadoras tienen medida fija y la bobina va por kilo sin largo", () => {
    expect(entradaDesdePedido({ ...base, producto: "laminas-separadoras", ancho: 90, largo: 90 })).toMatchObject({ ancho: 20, largo: 25 });
    const bobina = cotizarPedido({ ...base, producto: "bobinas-tubo", largo: 0, cantidad: 250.5 }, tarifas);
    expect(bobina.unidadVenta).toBe("Kg");
    expect(bobina.entrada.largo).toBe(0);
  });

  it("valida el pedido y el contacto", () => {
    expect(pedidoWebSchema.safeParse({ ...base, largo: 0 }).success).toBe(false);
    expect(pedidoWebSchema.safeParse({ ...base, producto: "bobinas-tubo", largo: 0 }).success).toBe(true);
    expect(pedidoWebSchema.safeParse({ ...base, cantidad: 10.5 }).success).toBe(false);
    expect(pedidoWebSchema.safeParse({ ...base, producto: "otra-cosa" }).success).toBe(false);
    const contacto = { nombre: "Ana", telefono: "11 5555-1234" };
    expect(pedidoWebSchema.safeParse({ ...base, contacto }).success).toBe(true);
    expect(pedidoWebSchema.safeParse({ ...base, contacto: { ...contacto, telefono: "123" } }).success).toBe(false);
    expect(pedidoWebSchema.safeParse({ ...base, contacto: { ...contacto, email: "no-es-mail" } }).success).toBe(false);
    const vacios = pedidoWebSchema.parse({ ...base, contacto: { ...contacto, email: "", empresa: " " } });
    expect(vacios.contacto).toEqual({ nombre: "Ana", telefono: "11 5555-1234", empresa: undefined, email: undefined, cuit: undefined });
  });

  it("el CUIT es optativo, pero si viene tiene que ser valido y queda con guiones", () => {
    const contacto = { nombre: "Ana", telefono: "11 5555-1234" };
    expect(pedidoWebSchema.parse({ ...base, contacto: { ...contacto, cuit: "33693450239" } }).contacto?.cuit).toBe("33-69345023-9");
    expect(pedidoWebSchema.parse({ ...base, contacto: { ...contacto, cuit: " 33 69345023 9 " } }).contacto?.cuit).toBe("33-69345023-9");
    expect(pedidoWebSchema.parse({ ...base, contacto: { ...contacto, cuit: "" } }).contacto?.cuit).toBeUndefined();
    const malo = pedidoWebSchema.safeParse({ ...base, contacto: { ...contacto, cuit: "33-69345023-8" } });
    expect(malo.success).toBe(false);
    expect(malo.error?.issues[0].path).toEqual(["contacto", "cuit"]);
    expect(pedidoWebSchema.safeParse({ ...base, contacto: { ...contacto, cuit: "12345678" } }).success).toBe(false); // un DNI
  });

  it("arma un resumen legible", () => {
    expect(resumenPedido(base)).toBe("Bolsas tipo riñón 40x50, estándar, 1 color 1 cara, 5.000 u.");
    expect(resumenPedido({ ...base, producto: "bobinas-tubo", colores: 0, cantidad: 300 })).toBe(
      "Bobinas tubo 40 cm de ancho, estándar, lisa, 300 kg",
    );
  });

  it("las medidas que se ofrecen son validas para cada producto", () => {
    for (const producto of SLUGS_PRODUCTO_WEB) {
      const { medidas } = PRODUCTOS_WEB[producto];
      expect(medidas.length, producto).toBeGreaterThan(0);
      expect(new Set<string>(medidas).size, producto).toBe(medidas.length);
      for (const m of medidas) {
        const [ancho, largo = 0] = m.split("x").map(Number);
        expect(pedidoWebSchema.safeParse({ ...base, producto, ancho, largo }).success, `${producto} ${m}`).toBe(true);
        expect(cotizarPedido({ ...base, producto, ancho, largo }, tarifas).precio, `${producto} ${m}`).toBeGreaterThan(0);
      }
    }
  });

  it("las transparentes: la de fondo y la de fuelle van boca x alto, las laterales al reves", () => {
    const medida = (producto: PedidoWeb["producto"]) => {
      const e = entradaDesdePedido({ ...base, producto, ancho: 30, largo: 40 });
      return [e.ancho, e.largo];
    };
    expect(medida("bolsas-de-fondo")).toEqual([30, 40]);
    expect(medida("bolsas-con-fuelle")).toEqual([30, 40]);
    expect(medida("bolsas-laterales")).toEqual([40, 30]);
    expect(medida("bolsas-con-pega")).toEqual([40, 30]);
  });

  it("la pega se cobra", () => {
    const precio = (producto: PedidoWeb["producto"]) => cotizarPedido({ ...base, producto }, tarifas).precio;
    expect(precio("bolsas-con-pega")).toBeGreaterThan(precio("bolsas-laterales"));
  });

  it("cada perfil usa materiales que existen en las tarifas", () => {
    for (const perfil of Object.values(PRODUCTOS_WEB)) {
      expect(tarifas.coefMaterial[perfil.material], perfil.nombre).toBeDefined();
    }
  });
});

describe("material, espesor y color elegidos", () => {
  const fondo: PedidoWeb = { ...base, producto: "bolsas-de-fondo", ancho: 20, largo: 30, colores: 0 };
  const item = (p: Partial<PedidoWeb>) => entradaDesdePedido({ ...fondo, ...p });
  const precio = (p: Partial<PedidoWeb>) => cotizarPedido({ ...fondo, ...p }, tarifas).precio;

  it("sin elegir nada, o eligiendo lo del producto, el precio es el del cotizador del sitio", () => {
    expect(precio({ material: "baja_densidad", color: "transparente", micrones: 60 })).toBe(precio({}));
    const ecommerce: Partial<PedidoWeb> = { producto: "bolsas-ecommerce" };
    expect(precio({ ...ecommerce, color: "blanco" })).toBe(precio(ecommerce));
    const consorcio: Partial<PedidoWeb> = { producto: "bolsas-de-consorcio" };
    expect(precio({ ...consorcio, material: "reciclado", color: "negro" })).toBe(precio(consorcio));
  });

  it("los micrones mandan sobre el espesor", () => {
    expect(item({ micrones: 100, espesor: "liviana" }).micrones).toBe(100);
    expect(precio({ micrones: 80 })).toBe(precio({ espesor: "reforzada" }));
    expect(precio({ micrones: 70 })).toBeGreaterThan(precio({}));
  });

  it("el color lleva 7 % de pigmento y el material cambia el precio", () => {
    expect(item({ color: "blanco" })).toMatchObject({ colorMaster: "Bco", masterPct: 0.07 });
    expect(precio({ color: "blanco" })).toBeGreaterThan(precio({}));
    expect(precio({ color: "color", colorDetalle: "azul" })).toBeGreaterThan(precio({ color: "blanco" }));
    expect(item({ material: "alta_densidad" })).toMatchObject({ material: "A/D", colorMaster: "Natural", masterPct: 0 });
    expect(precio({ material: "alta_densidad" })).toBeGreaterThan(precio({}));
    // El color habitual del producto tambien: la e-commerce blanca, las negras.
    expect(item({ producto: "bolsas-ecommerce" })).toMatchObject({ colorMaster: "Bco", masterPct: 0.07 });
    expect(item({ producto: "bolsas-de-consorcio" })).toMatchObject({ material: "Rec Tuti", colorMaster: "Negro", masterPct: 0.03 });
    expect(item({ producto: "bolsas-de-residuos" })).toMatchObject({ colorMaster: "Negro", masterPct: 0.07 });
    expect(item({ producto: "bolsas-tipo-rinon" }).masterPct).toBe(0);
    expect(item({ producto: "bolsas-de-consorcio", material: "baja_densidad" })).toMatchObject({ material: "B/D", colorMaster: "Negro", masterPct: 0.07 });
  });

  it("queda en la descripcion y en el resumen que lee Ventas", () => {
    const p = { ...fondo, material: "alta_densidad", color: "color", colorDetalle: "azul", micrones: 70 } as const;
    expect(cotizarPedido(p, tarifas).descripcion).toMatch(/Color A\/D de 20x30\/70mic.*azul/);
    expect(resumenPedido(p)).toBe("Bolsas transparentes de fondo 20x30, 70 micrones, alta densidad, azul, lisa, 5.000 u.");
  });

  it("rechaza lo que cotiza Ventas", () => {
    const ok = (p: object) => pedidoWebSchema.safeParse({ ...fondo, ...p }).success;
    expect([ok({ micrones: 120 }), ok({ micrones: 150 }), ok({ micrones: 10 })]).toEqual([true, false, false]);
    expect([ok({ material: "polipropileno" }), ok({ material: "reciclado" })]).toEqual([false, false]);
    const consorcio = { producto: "bolsas-de-consorcio" };
    expect(ok({ ...consorcio, material: "reciclado", color: "transparente" })).toBe(false);
    expect(ok({ ...consorcio, color: "blanco" })).toBe(false);
    expect(ok({ ...consorcio, material: "alta_densidad", color: "blanco" })).toBe(true);
  });
});
