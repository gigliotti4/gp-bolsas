import { describe, expect, it } from "vitest";
import { datosVacios } from "../ot/input";
import {
  aplicarCambios,
  camposCambiados,
  columnaDeSeccion,
  datosDeTarea,
  entregaDe,
  leerNotas,
  leerPdf,
  leerTarea,
  leerTitulo,
  numeroClienteDe,
  numeroDeTarea,
  ubicacionDeTarea,
  type TareaAsana,
} from "./tarea";

const tarea = (cambios: Partial<TareaAsana>): TareaAsana => ({
  gid: "1",
  nombre: "12-080 CLIENTE: Bs Tubo Cristal B/D de 30x40/60mic - Imp 2c/1c - Conf Fondo",
  notas: "",
  completada: false,
  creada: "2026-12-20T10:00:00.000Z",
  modificada: "2026-12-20T10:00:00.000Z",
  vence: null,
  ubicaciones: [{ proyecto: "Extrusión", seccion: "B/D Cristal (05 a 40)" }],
  ...cambios,
});

// Texto como el que da el PDF de la OT de la planta (anonimizado).
const PDF_LAMINA = `OP N: Fecha:
Medida: 57 Material: B/D Cilindro: 30 Ø
Micronaje: 70 Total Bob.: 12 Impresión:
Metros: 12.000 Kg. Material: 440,50 Kg Colores: 3 Cara's: 0:40:00
Mts x Bob: 1.000 Mts Kg. Lineal: 440,50 Kg 1 2
Color: Cristal Kg. Master: 0 0,00 Kg 3 4
Bob.Tipo: Lámina % Lineal: 50 % Postura: Polisol Apaisado
Tratado: 1 Cara\`s % Master: 0 %
Cliente SA (056) OC:
12-099`;

const PDF_LATERAL = `Medida: 35 Material: B/D Cilindro: 25 Ø
Micronaje: 60 Total Bob.: 1
Metros: 1.000 Kg. Material: 30 Kg Colores: 1 Cara's:
Mts x Bob: 1.000 Mts
Color: Blanco Kg. Master: 0
Bob.Tipo: Ab 1/Lado % Lineal: 50 %
40x50 Medida: 35 X 25`;

describe("titulo de la tarea", () => {
  it("lee numero, cliente, medidas e impresion", () => {
    const t = leerTitulo("12-021 FERVA: Bob Lamina Cristal B/D de 54/70mic -- Imp 3C/1C ¨Sigas T.Fusion - OC: 52189- 1/4");
    expect(t).toMatchObject({ mes: "12", nro: "021", cliente: "FERVA", colores: 3, caras: 1, confeccion: "Sin Confeccion", ancho: 54, micronaje: 70, material: "B/D", lamina: true });
    expect(t.descripcion).not.toMatch(/1\/4$/);
  });
  it("3C/1C es 3 colores en 1 cara y 1C/2C, 1 color en 2 caras", () => {
    expect(leerTitulo("12-001 X: Bs de 20x30/50mic - Imp 3C/1C").caras).toBe(1);
    expect(leerTitulo("12-002 X: Bs F5 de 23x50/25mic - Imp 1C/2C").colores).toBe(1);
    expect(leerTitulo("12-002 X: Bs F5 de 23x50/25mic - Imp 1C/2C").caras).toBe(2);
  });
  it("entiende «Impresión» con tilde y «Sin Imp.»", () => {
    expect(leerTitulo("12-058-Via: Bob Tubo BLANCO B/D de 30/30mic - Impresión 2c/1c - SIN CONF.")).toMatchObject({ colores: 2, confeccion: "Sin Confeccion" });
    expect(leerTitulo("12-059 X: Bob Tubo cristal B/D de 15/50mic - Sin Imp. - Sin Conf.").colores).toBe(0);
  });
  it("lee la espera entre parentesis y el fuelle", () => {
    expect(leerTitulo("(ESPERA MATERIAL) 12-010 X: Bs (F6) A/D natural de 40X50/60mic - Imp 1c/1c")).toMatchObject({ espera: "ESPERA MATERIAL", fuelle: "6", material: "A/D" });
  });
});

describe("notas y PDF", () => {
  it("lee los campos de la plantilla", () => {
    expect(leerNotas("Material Encargado: NATACHA\nCod. Interno: 582-MILOFI_01\nNota Venta: 01-554\nFecha de Entrega: 10 DIAS")).toMatchObject({ encargado: "NATACHA", codigo: "582-MILOFI_01", notaVenta: "01-554", entrega: "10 DIAS" });
  });
  it("lee el PDF de la planta", () => {
    expect(leerPdf(PDF_LAMINA)).toMatchObject({ medida: 57, material: "B/D", cilindro: 30, micronaje: 70, metros: 12000, mtsPorBobina: 1000, colores: 3, color: "Cristal", bobinaTipo: "Lámina", tratado: "1", postura: "Polisol", cliente: "Cliente SA (056)", numero: "12-099" });
  });
  it("el numero de cliente sale del PDF y si no del codigo", () => {
    expect(numeroClienteDe({ pdf: leerPdf(PDF_LAMINA), notas: leerNotas("") })).toBe("056");
    expect(numeroClienteDe({ pdf: null, notas: leerNotas("Cod. Interno: 82-X-01") })).toBe("082");
  });
});

describe("donde esta la tarea", () => {
  it("pendiente, sector con columna, terceros y administracion", () => {
    expect(ubicacionDeTarea(tarea({ ubicaciones: [{ proyecto: "Extrusión", seccion: "PENDIENTE REVISIÓN" }] }))).toEqual({ tipo: "pendiente" });
    expect(ubicacionDeTarea(tarea({}))).toMatchObject({ tipo: "sector", sector: "extrusion", columna: "bd-cristal-chico" });
    expect(ubicacionDeTarea(tarea({ ubicaciones: [{ proyecto: "Impresión", seccion: "sarratea - impresión tercero" }] }))).toMatchObject({ sector: "impresion", columna: "terceros", tercero: true });
    expect(ubicacionDeTarea(tarea({ ubicaciones: [{ proyecto: "Extrusión", seccion: "B/D Cristal (05 a 40)" }, { proyecto: "Administración", seccion: "Facturado y Avisado al Cliente" }] }))).toEqual({ tipo: "admin", estadoAdmin: "facturado" });
  });
  it("las matrices, la info importante y otros proyectos no son OT", () => {
    expect(ubicacionDeTarea(tarea({ nombre: "MATRIZ Extrusión" })).tipo).toBe("ignorar");
    expect(ubicacionDeTarea(tarea({ ubicaciones: [{ proyecto: "Impresión", seccion: "INFO IMPORTANTE" }] })).tipo).toBe("ignorar");
    expect(ubicacionDeTarea(tarea({ ubicaciones: [{ proyecto: "STOCK DE LA FÁBRICA", seccion: "A" }] })).tipo).toBe("ignorar");
  });
  it("las columnas de estado no se eligen", () => {
    expect(columnaDeSeccion("impresion", "Impresión 3 COLORES")).toBe("c3");
    expect(columnaDeSeccion("confeccion", "PENDIENTE REVISIÓN")).toBeNull();
  });
});

describe("datos de la OT", () => {
  it("la lateral toma el largo de la confeccion del PDF", () => {
    const d = datosDeTarea(leerTarea(tarea({ nombre: "12-081 X: Bs Ab 1/Lado Bco B/D de 25x35/60 mic - Con imp 1c/1c - Conf. Lateral" }), PDF_LATERAL));
    expect(d.extrusion.medida).toBe(35);
    expect(d.confeccion).toMatchObject({ tipo: "Lateral", largo: 25 });
    expect(d.extrusion.color).toBe("Blanco");
  });
  it("sin PDF usa el titulo y lo avisa en las observaciones", () => {
    const d = datosDeTarea(leerTarea(tarea({}), null));
    expect(d.extrusion).toMatchObject({ medida: 30, micronaje: 60, metros: 0, mtsPorBobina: null, material: "B/D" });
    expect(d.confeccion).toMatchObject({ tipo: "Fondo", largo: 40 });
    expect(d.impresion).toMatchObject({ colores: 2, caras: 1 });
    expect(d.observaciones).toMatch(/Sin PDF/);
  });
  it("en impresion de terceros la maquina dice Terceros", () => {
    const d = datosDeTarea(leerTarea(tarea({ ubicaciones: [{ proyecto: "Impresión", seccion: "sarratea - impresión tercero" }] }), null));
    expect(d.impresion.maquina).toBe("Terceros");
  });
});

describe("numero y entrega", () => {
  it("el numero lleva el año en que se creo la tarea", () => {
    expect(numeroDeTarea(leerTitulo("12-074 X: algo"), null, "2026-12-10T10:00:00Z")).toBe("2026-12-074");
    expect(numeroDeTarea(leerTitulo("12-074 X: algo"), null, "2027-01-03T10:00:00Z")).toBe("2026-12-074");
    expect(numeroDeTarea(leerTitulo("CLIENTE: sin numero"), null, "2026-12-10T10:00:00Z")).toBeNull();
  });
  it("la entrega es el vencimiento de la tarea o la del texto", () => {
    expect(entregaDe({ vence: "2027-01-10", creada: "2026-12-20T10:00:00Z", notas: leerNotas("") })).toBe("2027-01-10");
    expect(entregaDe({ vence: null, creada: "2026-12-20T10:00:00Z", notas: leerNotas("Fecha de Entrega: 10 DIAS") })).toBe("2026-12-30");
  });
});

describe("copiar solo lo que cambio en Asana", () => {
  it("lo corregido a mano y no tocado en Asana queda", () => {
    const antes = datosVacios();
    antes.extrusion.metros = 1000;
    antes.confeccion.largo = 35;
    const despues = structuredClone(antes);
    despues.extrusion.metros = 2000;
    const actual = structuredClone(antes);
    actual.confeccion.largo = 25; // corregido en el sistema
    expect(camposCambiados(antes, despues)).toEqual(["extrusion.metros"]);
    const r = aplicarCambios(actual, antes, despues);
    expect(r.extrusion.metros).toBe(2000);
    expect(r.confeccion.largo).toBe(25);
  });
  it("las observaciones no cuentan como cambio", () => {
    const antes = datosVacios();
    const despues = { ...structuredClone(antes), observaciones: "otra cosa" };
    expect(camposCambiados(antes, despues)).toEqual([]);
  });
});
