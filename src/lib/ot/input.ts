import { z } from "zod";
import {
  ABIERTOS,
  ADHESIVOS,
  BOBINA_TIPOS,
  COLORES_FILM,
  CONFECCIONES_OT,
  FUNDAS,
  GRADOS_MASTER,
  MAQUINAS_EXTRUSION,
  MATERIALES_OT,
  PALLETS,
  PCT_LINEAL_DEFECTO,
  PERFORACIONES,
  PISTAS,
  POSTURAS_IMPRESION,
  REFILADOS,
  RENDIMIENTOS_DEFECTO,
  SI_NO,
  TIPOS_EMBALAJE,
  TRATADOS,
} from "./opciones";

export type { OtCalculo } from "./calculo";

/**
 * Validacion de la Orden de Trabajo. La usan el servidor al guardar y el
 * editor en el navegador para el resumen en vivo. Las celdas del Excel se
 * indican como referencia.
 */

const texto = (max: number) => z.string().trim().max(max, `Máximo ${max} caracteres.`);

/** Prioridad de la OT (Excel nuevo de la planta). Las OT viejas no la traen: valen "Normal". */
export const PRIORIDADES_OT = ["Normal", "Urgente"] as const;
export type PrioridadOt = (typeof PRIORIDADES_OT)[number];

export const rendimientosSchema = z.object({
  kgPorHoraExtrusion: z.number().positive("Los kg por hora deben ser mayores a 0."),
  minPorColorMontaje: z.number().min(0),
  minPorCaraCada1000m: z.number().min(0),
  unidPorMinutoConfeccion: z.number().positive("Las unidades por minuto deben ser mayores a 0."),
  unidPaqueteInd: z.number().int().positive("El paquete individual debe tener al menos 1 unidad."),
  unidPaqueteGde: z.number().int().positive("El paquete grande debe tener al menos 1 unidad."),
});

const personaSchema = z.object({
  nombre: texto(80),
  dni: texto(20),
  localidad: texto(80),
  telefono: texto(40),
});

export const transporteSchema = z.object({
  remitente: personaSchema,
  destinatario: personaSchema.extend({ direccion: texto(120), codigoPostal: texto(12) }),
  bultos: texto(40),
  observaciones: texto(400),
});

export const otDatosSchema = z
  .object({
    /** D11: descripcion libre del producto. */
    descripcionMaterial: texto(300),
    prioridad: z.enum(PRIORIDADES_OT).optional(),
    extrusion: z.object({
      maquina: z.enum(MAQUINAS_EXTRUSION).nullable(), // F14
      medida: z.number({ error: "Ingresá la medida." }).positive("La medida debe ser mayor a 0.").max(300, "La medida máxima es 300 cm."), // D15
      micronaje: z.number({ error: "Ingresá el micronaje." }).positive("El micronaje debe ser mayor a 0.").max(500, "El micronaje máximo es 500."), // D17
      metros: z.number({ error: "Ingresá los metros." }).min(0, "Los metros no pueden ser negativos.").max(1_000_000), // D19
      mtsPorBobina: z.number().positive("Los metros por bobina deben ser mayores a 0.").nullable(), // D21
      color: z.enum(COLORES_FILM).nullable(), // D23
      /** Nombre del color cuando el film es "Color" (amarillo, "RosaF1761"). */
      colorDetalle: texto(40).optional(),
      bobinaTipo: z.enum(BOBINA_TIPOS).nullable(), // D25
      tratado: z.enum(TRATADOS).nullable(), // D27
      material: z.enum(MATERIALES_OT).nullable(), // G15
      pctLineal: z.number({ error: "Ingresá el % lineal." }).min(0, "El % lineal va de 0 a 100.").max(100, "El % lineal va de 0 a 100."), // G25
      pctMaster: z.number({ error: "Ingresá el % master." }).min(0, "El % master va de 0 a 100.").max(100, "El % master va de 0 a 100."), // G27
      gradoMaster: z.enum(GRADOS_MASTER).nullable(), // B65
      /** Lo que pidio el cliente en kg (referencia; los kg a extruir salen de los metros). */
      kgPedido: z.number().positive("Los kg pedidos deben ser mayores a 0.").max(1_000_000).nullable().optional(),
      /** Codigos de materia prima del Excel nuevo ("220"). Texto libre. */
      codigoMaterial: texto(30).optional(),
      codigoLineal: texto(30).optional(),
      masterColor: texto(40).optional(),
      codigoMaster: texto(30).optional(),
      /** Nota para el sector (sale en su bloque del PDF y en la tablet). */
      nota: texto(500).optional(),
    })
      // El resto es polietileno: si lineal + master pasan de 100, el kg de material da negativo.
      .refine((e) => e.pctLineal + e.pctMaster <= 100, { path: ["pctMaster"], message: "El % lineal más el % master no pueden pasar de 100." }),
    impresion: z.object({
      cilindro: z.number().positive("El cilindro debe ser mayor a 0.").max(200).nullable(), // K15
      carasIguales: z.enum(SI_NO).nullable(), // O15
      posturas: z.number().int().min(1).max(4).nullable(), // O17 (null = Continuo)
      colores: z.number().int().min(0).max(6, "Como máximo 6 colores."), // K19
      /** Nombre de cada color, en orden ("Azul", "Celeste"). Las OT viejas no lo traen. */
      tintas: z.array(z.string().trim().max(40, "El nombre del color admite hasta 40 caracteres.")).max(6).optional(),
      caras: z.union([z.literal(1), z.literal(2)]), // N19
      postura: z.enum(POSTURAS_IMPRESION).nullable(), // J27
      tacoReg: z.boolean(), // K31
      tacoGp: z.boolean(), // K32
      infoAdic: z.boolean(), // K33
      abierto1Lado: z.boolean(), // O31
      refilado: z.boolean(), // O32
      otros: z.boolean(), // O33
      /** Maquina impresora (texto libre, como el Excel nuevo). */
      maquina: texto(40).optional(),
      nota: texto(500).optional(),
    }),
    confeccion: z.object({
      tipo: z.enum(CONFECCIONES_OT), // K43
      /** Largo de la bolsa. Sin cilindro es obligatorio (OT 12-030 Tidar); con cilindro es opcional y, si se carga, manda sobre cilindro / posturas. */
      largo: z.number().positive("El largo debe ser mayor a 0.").max(1000, "El largo máximo es 1000 cm.").nullable().optional(), // K45
      refilado: z.enum(REFILADOS).nullable(), // I47
      abierto: z.enum(ABIERTOS).nullable(), // K47
      perforacion: z.enum(PERFORACIONES).nullable(), // L47
      adhesivo: z.enum(ADHESIVOS).nullable(), // O47
      ultrasonido: z.enum(SI_NO).nullable(), // I49
      troquelado: z.enum(SI_NO).nullable(), // K49
      troquelManual: z.enum(SI_NO).nullable(), // P48
      pista: z.enum(PISTAS), // N55
      nota: texto(500).optional(),
    }),
    embalaje: z.object({
      tipo: z.enum(TIPOS_EMBALAJE), // N60
      funda: texto(60), // N65
      fundaMedida: z.enum(FUNDAS).nullable(), // N69
      pallet: z.enum(PALLETS).nullable(), // N70
      envioTransporte: z.boolean(), // N71
    }),
    nota: texto(1000), // I59
    observaciones: texto(1000), // L59
    muestra: texto(1000), // P59
    rendimientos: rendimientosSchema,
    /** Se completa despues, desde la pantalla de etiqueta de transporte. */
    transporte: transporteSchema.optional(),
  })
  .superRefine((d, ctx) => {
    if (d.confeccion.tipo !== "Sin Confeccion" && d.impresion.cilindro === null && !d.confeccion.largo) {
      ctx.addIssue({
        code: "custom",
        path: ["impresion", "cilindro"],
        message: "Ingresá el cilindro o, si la bolsa no se imprime, el largo en Confección.",
      });
    }
  });

export const ordenSchema = z.object({
  clienteId: z.number().int().positive("Elegí el cliente."),
  presupuestoId: z.number().int().positive().nullable(),
  presupuestoItemId: z.number().int().positive().nullable(),
  oc: texto(60),
  trabajo: texto(200).min(1, "Ingresá el trabajo."),
  codigoInterno: texto(50),
  fechaEntrega: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha de entrega inválida."),
  datos: otDatosSchema,
});

export type OtDatos = z.infer<typeof otDatosSchema>;
export type OtTransporte = z.infer<typeof transporteSchema>;
export type OrdenPayload = z.infer<typeof ordenSchema>;

/** Datos de una OT vacia, con los valores por defecto de la planilla. */
export function datosVacios(): OtDatos {
  return {
    descripcionMaterial: "",
    extrusion: {
      maquina: null,
      medida: 0,
      micronaje: 0,
      metros: 0,
      mtsPorBobina: null,
      color: null,
      bobinaTipo: "Tubo",
      tratado: null,
      material: "B/D",
      pctLineal: PCT_LINEAL_DEFECTO,
      pctMaster: 0,
      gradoMaster: null,
    },
    impresion: {
      cilindro: null,
      carasIguales: null,
      posturas: 1,
      colores: 0,
      tintas: [],
      caras: 1,
      postura: null,
      tacoReg: false,
      tacoGp: false,
      infoAdic: false,
      abierto1Lado: false,
      refilado: false,
      otros: false,
    },
    confeccion: {
      tipo: "Fondo",
      refilado: null,
      abierto: null,
      perforacion: null,
      adhesivo: null,
      ultrasonido: null,
      troquelado: null,
      troquelManual: null,
      largo: null,
      pista: "Simple",
    },
    embalaje: {
      tipo: "Bolsa",
      funda: "sin funda",
      fundaMedida: null,
      pallet: null,
      envioTransporte: false,
    },
    nota: "",
    observaciones: "",
    muestra: "",
    rendimientos: { ...RENDIMIENTOS_DEFECTO },
  };
}
