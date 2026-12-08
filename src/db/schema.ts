import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { ItemEntrada, ResultadoItem } from "@/lib/pricing/types";
import type { ParametrosUsd } from "@/lib/pricing/tarifas";
import type { OtCalculo, OtDatos } from "@/lib/ot/input";
import { ESTADOS_OT } from "../lib/ot/opciones";

export const ROLES = ["admin", "vendedor"] as const;
export const MODOS_DOLAR = ["bna", "manual"] as const;
export const ESTADOS_PRESUPUESTO = [
  "borrador",
  "enviado",
  "aceptado",
  "rechazado",
] as const;
/** Condicion frente al IVA del cliente (necesaria para facturar en ARCA). */
export const CONDICIONES_IVA = [
  "Responsable Inscripto",
  "Monotributo",
  "Exento",
  "Consumidor Final",
] as const;

export const usuarios = pgTable(
  "usuarios",
  {
    id: serial("id").primaryKey(),
    nombre: text("nombre").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    rol: text("rol", { enum: ROLES }).notNull().default("vendedor"),
    activo: boolean("activo").notNull().default(true),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("usuarios_email_uq").on(t.email)],
);

/**
 * Vendedores a los que se asignan los clientes. No son necesariamente usuarios
 * de la app (vienen del listado de clientes del sistema anterior).
 */
export const vendedores = pgTable(
  "vendedores",
  {
    id: serial("id").primaryKey(),
    nombre: text("nombre").notNull(),
    /** Comision sobre la venta (0.05 = 5%). */
    comision: doublePrecision("comision").notNull().default(0),
    activo: boolean("activo").notNull().default(true),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("vendedores_nombre_uq").on(t.nombre)],
);

export const clientes = pgTable(
  "clientes",
  {
    id: serial("id").primaryKey(),
    razonSocial: text("razon_social").notNull(),
    /** CUIT sin guiones. Opcional en el MVP; obligatorio al facturar (etapa 1.5). */
    cuit: text("cuit"),
    condicionIva: text("condicion_iva", { enum: CONDICIONES_IVA }),
    /** Contacto de ventas. */
    contacto: text("contacto"),
    telefono: text("telefono"),
    email: text("email"),
    /** Direccion comercial. */
    direccion: text("direccion"),
    /** Observaciones. */
    notas: text("notas"),
    activo: boolean("activo").notNull().default(true),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),

    // Campos del listado de clientes del sistema anterior.
    idExterno: integer("id_externo"),
    codigo: text("codigo"),
    nombreFantasia: text("nombre_fantasia"),
    tipoDocumento: text("tipo_documento"),
    numeroDocumento: text("numero_documento"),
    sexo: text("sexo"),
    fechaNacimiento: date("fecha_nacimiento", { mode: "string" }),
    tipoRelacion: text("tipo_relacion"),
    sucursal: text("sucursal"),
    tipoCliente: text("tipo_cliente"),
    listaPrecios: text("lista_precios"),
    telefono2: text("telefono_2"),
    emailFiscal: text("email_fiscal"),
    sitioWeb: text("sitio_web"),
    emailComprobantes: text("email_comprobantes"),
    fechaInicioActividades: date("fecha_inicio_actividades", { mode: "string" }),
    nroIibb: text("nro_iibb"),
    condicionIibb: text("condicion_iibb"),
    jurisdiccion: text("jurisdiccion"),
    pais: text("pais"),
    direccionFiscal: text("direccion_fiscal"),
    localidadFiscal: text("localidad_fiscal"),
    cpFiscal: text("cp_fiscal"),
    provinciaFiscal: text("provincia_fiscal"),
    localidad: text("localidad"),
    codigoPostal: text("codigo_postal"),
    provincia: text("provincia"),
    vendedorId: integer("vendedor_id").references(() => vendedores.id),
    condicionVenta: text("condicion_venta"),
    condicionEntrega: text("condicion_entrega"),
    transporte: text("transporte"),
    cuentaImputar: text("cuenta_imputar"),
    creditoMaximo: doublePrecision("credito_maximo"),
    creditoMaximoB: doublePrecision("credito_maximo_b"),
    saldo: doublePrecision("saldo"),
    saldoB: doublePrecision("saldo_b"),
    saldoTotal: doublePrecision("saldo_total"),
    pendienteCobro: doublePrecision("pendiente_cobro"),
    pendienteCobroB: doublePrecision("pendiente_cobro_b"),
    pendienteCobroTotal: doublePrecision("pendiente_cobro_total"),
    fechaUltimaVenta: date("fecha_ultima_venta", { mode: "string" }),
    fechaUltimaVentaB: date("fecha_ultima_venta_b", { mode: "string" }),
    cobrador: text("cobrador"),
    ejecutivoCuenta: text("ejecutivo_cuenta"),
    tipoPago: text("tipo_pago"),
    metodoPago: text("metodo_pago"),
    banco: text("banco"),
    contactoAdmNombre: text("contacto_adm_nombre"),
    contactoAdmTelefono: text("contacto_adm_telefono"),
    contactoAdmEmail: text("contacto_adm_email"),
    contactoVentasTelefono: text("contacto_ventas_telefono"),
    contactoVentasEmail: text("contacto_ventas_email"),
    /** Descuento asignado (0.05 = 5%). */
    descuento: doublePrecision("descuento"),
    calificacion: text("calificacion"),
    excluidoRg5329: boolean("excluido_rg5329").notNull().default(false),
    motivoExclusion: text("motivo_exclusion"),
    excluidoDesde: date("excluido_desde", { mode: "string" }),
    excluidoHasta: date("excluido_hasta", { mode: "string" }),
    fechaAltaOrigen: date("fecha_alta_origen", { mode: "string" }),
    usuarioAltaOrigen: text("usuario_alta_origen"),
    fechaEdicionOrigen: date("fecha_edicion_origen", { mode: "string" }),
    usuarioEdicionOrigen: text("usuario_edicion_origen"),
  },
  (t) => [
    index("clientes_razon_social_idx").on(t.razonSocial),
    index("clientes_vendedor_idx").on(t.vendedorId),
    index("clientes_id_externo_idx").on(t.idExterno),
  ],
);

/**
 * Parametros de costo versionados. Cada vez que el dueno guarda cambios se
 * inserta una fila nueva; la vigente es la mas reciente. Los presupuestos
 * apuntan a la version con la que se calcularon, asi un presupuesto viejo
 * siempre se puede reproducir.
 */
export const parametrosCosto = pgTable("parametros_costo", {
  id: serial("id").primaryKey(),
  /** Dolar manual. Se usa si el modo es "manual" o si no hay cotizacion BNA disponible. */
  dolar: doublePrecision("dolar").notNull(),
  dolarModo: text("dolar_modo", { enum: MODOS_DOLAR }).notNull().default("bna"),
  datos: jsonb("datos").$type<ParametrosUsd>().notNull(),
  motivo: text("motivo"),
  creadoPor: integer("creado_por").references(() => usuarios.id),
  creadoEn: timestamp("creado_en").notNull().defaultNow(),
});

/** Cada cotizacion del dolar oficial traida del Banco Nacion (o del respaldo). */
export const cotizacionesDolar = pgTable("cotizaciones_dolar", {
  id: serial("id").primaryKey(),
  compra: doublePrecision("compra"),
  venta: doublePrecision("venta").notNull(),
  fuente: text("fuente", { enum: ["bna", "dolarapi"] }).notNull(),
  /** Fecha y hora que informa la fuente, tal cual. */
  fechaFuente: text("fecha_fuente"),
  obtenidoEn: timestamp("obtenido_en").notNull().defaultNow(),
});

export const presupuestos = pgTable(
  "presupuestos",
  {
    id: serial("id").primaryKey(),
    /** Numero correlativo legible, ej. "2026-0001". */
    numero: text("numero").notNull(),
    clienteId: integer("cliente_id")
      .notNull()
      .references(() => clientes.id),
    vendedorId: integer("vendedor_id")
      .notNull()
      .references(() => usuarios.id),
    parametrosId: integer("parametros_id")
      .notNull()
      .references(() => parametrosCosto.id),
    estado: text("estado", { enum: ESTADOS_PRESUPUESTO })
      .notNull()
      .default("borrador"),
    condicion: text("condicion").notNull().default("30 dias"),
    conFactura: boolean("con_factura").notNull().default(false),
    /** Dolar con el que se cotizo. */
    dolar: doublePrecision("dolar").notNull(),
    validezDias: integer("validez_dias").notNull().default(7),
    notas: text("notas"),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("presupuestos_numero_uq").on(t.numero),
    index("presupuestos_cliente_idx").on(t.clienteId),
    index("presupuestos_estado_idx").on(t.estado),
  ],
);

export const presupuestoItems = pgTable(
  "presupuesto_items",
  {
    id: serial("id").primaryKey(),
    presupuestoId: integer("presupuesto_id")
      .notNull()
      .references(() => presupuestos.id, { onDelete: "cascade" }),
    orden: integer("orden").notNull(),
    descripcion: text("descripcion"),
    /** Codigo interno del diseno (hoja "Cod Clientes" del Excel). */
    codigoInterno: text("codigo_interno"),
    entrada: jsonb("entrada").$type<ItemEntrada>().notNull(),
    /** Resultado del calculo guardado tal cual se cotizo. */
    resultado: jsonb("resultado").$type<ResultadoItem>().notNull(),
    /** Cantidad pedida (unidades o kg segun unidadVenta). Opcional. */
    cantidad: doublePrecision("cantidad"),
    /** Precio unitario final cotizado, segun la condicion del presupuesto. */
    precio: doublePrecision("precio").notNull(),
  },
  (t) => [index("items_presupuesto_idx").on(t.presupuestoId)],
);

/**
 * Ordenes de trabajo (reemplazan la hoja "OT Produccion" del Excel). El
 * formulario completo va en `datos` y las formulas congeladas al guardar en
 * `calculo`, igual que entrada/resultado en los items de presupuesto.
 */
export const ordenesTrabajo = pgTable(
  "ordenes_trabajo",
  {
    id: serial("id").primaryKey(),
    /** "AAAA-MM-NNN", reinicia cada mes. */
    numero: text("numero").notNull(),
    clienteId: integer("cliente_id")
      .notNull()
      .references(() => clientes.id),
    /** Origen opcional: presupuesto aceptado e item del que se genero. */
    presupuestoId: integer("presupuesto_id").references(() => presupuestos.id),
    presupuestoItemId: integer("presupuesto_item_id").references(() => presupuestoItems.id, {
      onDelete: "set null",
    }),
    creadoPor: integer("creado_por")
      .notNull()
      .references(() => usuarios.id),
    estado: text("estado", { enum: ESTADOS_OT }).notNull().default("pendiente"),
    /** Orden de compra del cliente. */
    oc: text("oc"),
    /** Descripcion corta del trabajo. */
    trabajo: text("trabajo").notNull(),
    /** Codigo interno del diseno (misma idea que presupuesto_items.codigo_interno). */
    codigoInterno: text("codigo_interno"),
    fechaEntrega: date("fecha_entrega", { mode: "string" }).notNull(),
    datos: jsonb("datos").$type<OtDatos>().notNull(),
    calculo: jsonb("calculo").$type<OtCalculo>().notNull(),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ordenes_numero_uq").on(t.numero),
    index("ordenes_cliente_idx").on(t.clienteId),
    index("ordenes_estado_idx").on(t.estado),
    index("ordenes_presupuesto_idx").on(t.presupuestoId),
  ],
);

export { ESTADOS_OT };

export type Usuario = typeof usuarios.$inferSelect;
export type Cliente = typeof clientes.$inferSelect;
export type NuevoCliente = typeof clientes.$inferInsert;
export type Vendedor = typeof vendedores.$inferSelect;
export type Presupuesto = typeof presupuestos.$inferSelect;
export type PresupuestoItem = typeof presupuestoItems.$inferSelect;
export type CotizacionDolar = typeof cotizacionesDolar.$inferSelect;
export type ParametrosCostoFila = typeof parametrosCosto.$inferSelect;
export type OrdenTrabajo = typeof ordenesTrabajo.$inferSelect;
