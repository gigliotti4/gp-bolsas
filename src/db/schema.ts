import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { ItemEntrada, ResultadoItem } from "@/lib/pricing/types";
import type { ParametrosUsd } from "@/lib/pricing/tarifas";
import type { OtCalculo, OtDatos } from "@/lib/ot/input";
import { ESTADOS_ETAPA, ESTADOS_OT, SECTORES, UNIDADES_PRODUCIDO, type Sector } from "../lib/ot/opciones";
import { CIERRES_TRAMO, MOTIVOS_PARADA } from "../lib/ot/tramos";
import { MOTIVOS_CIERRE } from "../lib/calendario";
import { ESTADOS_PRESUPUESTO, TIPOS_EVENTO_PRESUPUESTO } from "../lib/presupuesto-estados";
import { ALICUOTAS_IVA, CONDICIONES_IVA, ORIGENES_COMPROBANTE, TIPOS_COMPROBANTE } from "../lib/facturacion";
import { CANALES_VENTA } from "../lib/canales";
import { ESTADOS_NOTA_VENTA, UNIDADES_NOTA_VENTA } from "../lib/nota-venta";
import type { Permiso } from "../lib/permisos";
import { ACCIONES_HISTORIAL, ENTIDADES_HISTORIAL, type CambioHistorial } from "../lib/historial";
import { ESTADOS_PEDIDO_WEB, ORIGENES_PEDIDO_WEB, ROLES_MENSAJE_ASISTENTE } from "../lib/pedidos-web-estados";
import type { CondicionPedidoWeb, PedidoWeb } from "../lib/cotizador-web";
import { TIPOS_ARCHIVO_PEDIDO } from "../lib/archivos-pedido";

/** admin: el duenio. vendedor: presupuestos y clientes. operario: tablet de un sector. */
export const ROLES = ["admin", "vendedor", "operario"] as const;
export const MODOS_DOLAR = ["bna", "manual"] as const;

export const usuarios = pgTable(
  "usuarios",
  {
    id: serial("id").primaryKey(),
    nombre: text("nombre").notNull(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    rol: text("rol", { enum: ROLES }).notNull().default("vendedor"),
    /** Solo para operarios: sector cuya tablet usa. */
    sector: text("sector", { enum: SECTORES }),
    /** Solo para rol vendedor: su fila en `vendedores` (la de los clientes asignados). */
    vendedorId: integer("vendedor_id").references(() => vendedores.id),
    /** Permisos ajustados por el admin (`src/lib/permisos.ts`); null = los del rol. El admin siempre tiene todos. */
    permisos: jsonb("permisos").$type<Permiso[]>(),
    activo: boolean("activo").notNull().default(true),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("usuarios_email_uq").on(t.email), uniqueIndex("usuarios_vendedor_uq").on(t.vendedorId)],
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
    activo: boolean("activo").notNull().default(true),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("vendedores_nombre_uq").on(t.nombre)],
);

/**
 * Comision por canal de venta (la misma para todos los vendedores): un porcentaje
 * para la primera compra del cliente y otro para las siguientes. Fracciones (0.015 = 1,5 %).
 * Una fila por canal; las que faltan valen 0 (`completarReglas`).
 */
export const comisionesCanal = pgTable("comisiones_canal", {
  canal: text("canal", { enum: CANALES_VENTA }).primaryKey(),
  primera: doublePrecision("primera").notNull().default(0),
  siguientes: doublePrecision("siguientes").notNull().default(0),
  actualizadoEn: timestamp("actualizado_en").notNull().defaultNow(),
});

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
    /** Por donde llego el cliente: define la comision del vendedor (`comisiones_canal`). */
    canal: text("canal", { enum: CANALES_VENTA }),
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
    /** Fecha del ultimo cambio de estado (la bitacora completa esta en presupuesto_eventos). */
    estadoEn: timestamp("estado_en").notNull().defaultNow(),
    condicion: text("condicion").notNull().default("30 dias"),
    conFactura: boolean("con_factura").notNull().default(false),
    /** Cobrar el polimero de impresion (por unica vez, en la primera compra o con un diseño nuevo). */
    cobraPolimero: boolean("cobra_polimero").notNull().default(false),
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
    /** Columna del tablero de Administracion una vez terminada (`ESTADOS_ADMIN`); null = "Terminado en produccion". */
    estadoAdmin: text("estado_admin"),
    /** Columna elegida a mano en cada tablero de sector (`{ extrusion: "terceros" }`); sin clave = la automatica. */
    columnasTablero: jsonb("columnas_tablero").$type<Partial<Record<Sector, string>>>(),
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

/**
 * Bitacora del presupuesto: cada cambio de estado (de -> a) y las notas de
 * seguimiento comercial ("llame", "mando OC por WhatsApp").
 */
export const presupuestoEventos = pgTable(
  "presupuesto_eventos",
  {
    id: serial("id").primaryKey(),
    presupuestoId: integer("presupuesto_id")
      .notNull()
      .references(() => presupuestos.id, { onDelete: "cascade" }),
    tipo: text("tipo", { enum: TIPOS_EVENTO_PRESUPUESTO }).notNull(),
    /** Solo para tipo "estado". */
    de: text("de", { enum: ESTADOS_PRESUPUESTO }),
    a: text("a", { enum: ESTADOS_PRESUPUESTO }),
    nota: text("nota"),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [index("presupuesto_eventos_presupuesto_idx").on(t.presupuestoId, t.creadoEn)],
);

/**
 * Historial de presupuestos y OT: quien creo, edito, cambio de estado o trabajo
 * cada uno, y en las ediciones que campos cambiaron. `entidad_id` apunta al
 * presupuesto o a la OT segun `entidad` (sin FK: es una sola tabla para los dos).
 */
export const historial = pgTable(
  "historial",
  {
    id: serial("id").primaryKey(),
    entidad: text("entidad", { enum: ENTIDADES_HISTORIAL }).notNull(),
    entidadId: integer("entidad_id").notNull(),
    accion: text("accion", { enum: ACCIONES_HISTORIAL }).notNull(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id),
    resumen: text("resumen").notNull(),
    cambios: jsonb("cambios").$type<CambioHistorial[]>(),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [
    index("historial_entidad_idx").on(t.entidad, t.entidadId, t.creadoEn),
    index("historial_usuario_idx").on(t.usuarioId, t.creadoEn),
    index("historial_creado_idx").on(t.creadoEn),
  ],
);

/**
 * Maquinas de la planta (control de produccion). No se borran: se desactivan,
 * asi las etapas viejas conservan en que maquina se hicieron. Las horas por
 * dia y los dias por semana son la base para medir cuanto trabajo cada una.
 */
export const maquinas = pgTable(
  "maquinas",
  {
    id: serial("id").primaryKey(),
    sector: text("sector", { enum: SECTORES }).notNull(),
    nombre: text("nombre").notNull(),
    /** En extrusion, el numero con que la OT nombra la maquina ("1", "2", "3"): precarga la tablet. */
    codigo: text("codigo"),
    /** Posicion en los listados de la planta. */
    orden: integer("orden").notNull().default(0),
    horasPorDia: doublePrecision("horas_por_dia").notNull(),
    diasPorSemana: integer("dias_por_semana").notNull().default(5),
    /** La mejor del sector: los reportes la miran aparte. */
    principal: boolean("principal").notNull().default(false),
    activa: boolean("activa").notNull().default(true),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("maquinas_nombre_uq").on(t.nombre)],
);

/** Dias en que no se trabaja, de `desde` a `hasta` inclusive: toda la planta (maquina null) o una maquina. */
export const calendarioPlanta = pgTable("calendario_planta", {
  id: serial("id").primaryKey(),
  desde: date("desde", { mode: "string" }).notNull(),
  hasta: date("hasta", { mode: "string" }).notNull(),
  maquinaId: integer("maquina_id").references(() => maquinas.id),
  motivo: text("motivo", { enum: MOTIVOS_CIERRE }).notNull(),
  detalle: text("detalle"),
  creadoPor: integer("creado_por")
    .notNull()
    .references(() => usuarios.id),
  creadoEn: timestamp("creado_en").notNull().defaultNow(),
});

/** Meta de extrusion en kg por mes: vale desde `mes` ("AAAA-MM") hasta la siguiente. Sin filas, META_EXTRUSION_KG_MES. */
export const metasExtrusion = pgTable("metas_extrusion", {
  mes: text("mes").primaryKey(),
  kg: doublePrecision("kg").notNull(),
  actualizadoPor: integer("actualizado_por")
    .notNull()
    .references(() => usuarios.id),
  actualizadoEn: timestamp("actualizado_en").notNull().defaultNow(),
});

/** Ajustes del tablero de control: una sola fila (id 1). */
export const controlAjustes = pgTable("control_ajustes", {
  id: integer("id").primaryKey(),
  /** Primer dia que se mide (el piloto con las tablets). Null: todo. */
  medicionDesde: date("medicion_desde", { mode: "string" }),
  actualizadoPor: integer("actualizado_por").references(() => usuarios.id),
  actualizadoEn: timestamp("actualizado_en").notNull().defaultNow(),
});

/**
 * Etapas de produccion de una OT: una por sector, en orden fijo
 * (extrusion -> impresion -> confeccion). Se crean al pasar la OT a
 * produccion y las trabaja la tablet de cada sector.
 */
/**
 * Pantallas de TV de la planta: cada una muestra lo que tiene que hacer un sector, sin login.
 * La tele entra con su codigo (/tv/CODIGO); quitar la pantalla o cambiarle el codigo la corta.
 */
export const pantallas = pgTable(
  "pantallas",
  {
    id: serial("id").primaryKey(),
    nombre: text("nombre").notNull(),
    sector: text("sector", { enum: SECTORES }).notNull(),
    /** LARGO_CODIGO caracteres de ALFABETO_CODIGO (src/lib/pantalla.ts), sin guion. */
    codigo: text("codigo").notNull(),
    /** Ultima vez que la tele pidio la pantalla (se anota cada 5 minutos como mucho). */
    ultimoAccesoEn: timestamp("ultimo_acceso_en"),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("pantallas_codigo_uq").on(t.codigo)],
);

export const otEtapas = pgTable(
  "ot_etapas",
  {
    id: serial("id").primaryKey(),
    ordenId: integer("orden_id")
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: "cascade" }),
    sector: text("sector", { enum: SECTORES }).notNull(),
    /** Posicion en la secuencia (1..3). */
    orden: integer("orden").notNull(),
    estado: text("estado", { enum: ESTADOS_ETAPA }).notNull().default("pendiente"),
    /** Maquina en la que se hizo (la elige la tablet al iniciar). Null: sin dato o extrusion de un tercero. */
    maquinaId: integer("maquina_id").references(() => maquinas.id),
    /** Primer "iniciar". */
    iniciadaEn: timestamp("iniciada_en"),
    /** Inicio del tramo abierto; null si no esta en curso. */
    ultimoInicioEn: timestamp("ultimo_inicio_en"),
    /** Suma de los tramos ya cerrados (pausas o fin). */
    minutosTrabajados: doublePrecision("minutos_trabajados").notNull().default(0),
    terminadaEn: timestamp("terminada_en"),
    producido: doublePrecision("producido"),
    unidadProducido: text("unidad_producido", { enum: UNIDADES_PRODUCIDO }),
    /** Siempre en kg. */
    merma: doublePrecision("merma"),
    /** Lineas "dd/mm hh:mm — texto" que anexa el operario. */
    observaciones: text("observaciones"),
    /** "Hay un problema": lo marca el operario, lo resuelve el admin. */
    problema: boolean("problema").notNull().default(false),
    problemaNota: text("problema_nota"),
    actualizadoEn: timestamp("actualizado_en").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ot_etapas_orden_sector_uq").on(t.ordenId, t.sector),
    index("ot_etapas_sector_estado_idx").on(t.sector, t.estado),
  ],
);

/**
 * Tramos de trabajo de una etapa: cada vez que la maquina arranca y para (o
 * cambia el turno) queda uno, con maquina, operario, lo producido y el scrap
 * desde la carga anterior y, si se paro, el motivo. De aca sale la produccion
 * por dia y las horas de cada maquina. Hay a lo sumo uno abierto por etapa.
 */
export const otTramos = pgTable(
  "ot_tramos",
  {
    id: serial("id").primaryKey(),
    etapaId: integer("etapa_id")
      .notNull()
      .references(() => otEtapas.id, { onDelete: "cascade" }),
    /** Null: extrusion de un tercero o etapa iniciada antes de registrar la maquina. */
    maquinaId: integer("maquina_id").references(() => maquinas.id),
    /** Quien trabaja: un usuario de planta (los usuarios con sector son el personal). */
    operarioId: integer("operario_id").references(() => usuarios.id),
    inicio: timestamp("inicio").notNull(),
    /** Null mientras la maquina sigue trabajando. */
    fin: timestamp("fin"),
    /** Lo producido en el tramo (null: se cerro sin carga, p. ej. al cancelar la OT). */
    producido: doublePrecision("producido"),
    unidad: text("unidad", { enum: UNIDADES_PRODUCIDO }),
    /** Siempre en kg. */
    scrap: doublePrecision("scrap"),
    /** Como termino: parada (con motivo), cambio de turno o fin de la etapa. */
    cierre: text("cierre", { enum: CIERRES_TRAMO }),
    motivo: text("motivo", { enum: MOTIVOS_PARADA }),
    nota: text("nota"),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [
    index("ot_tramos_etapa_idx").on(t.etapaId),
    index("ot_tramos_inicio_idx").on(t.inicio),
    uniqueIndex("ot_tramos_abierto_uq").on(t.etapaId).where(sql`${t.fin} is null`),
  ],
);

/**
 * Bobinas de una OT: extrusion carga cada una al terminarla (metros y peso),
 * impresion marca cual imprimio y confeccion cual consumio. Cada paso queda
 * con su tramo de trabajo; lo producido del tramo sale de sus bobinas.
 */
export const otBobinas = pgTable(
  "ot_bobinas",
  {
    id: serial("id").primaryKey(),
    ordenId: integer("orden_id")
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: "cascade" }),
    /** 1, 2, 3... dentro de la OT. */
    numero: integer("numero").notNull(),
    metros: doublePrecision("metros").notNull(),
    /** Peso al salir de la extrusora. */
    kg: doublePrecision("kg").notNull(),
    extruidaEn: timestamp("extruida_en").notNull(),
    extruidaPor: integer("extruida_por").references(() => usuarios.id),
    extrusionTramoId: integer("extrusion_tramo_id").references(() => otTramos.id, { onDelete: "set null" }),
    impresaEn: timestamp("impresa_en"),
    impresaPor: integer("impresa_por").references(() => usuarios.id),
    impresionTramoId: integer("impresion_tramo_id").references(() => otTramos.id, { onDelete: "set null" }),
    consumidaEn: timestamp("consumida_en"),
    consumidaPor: integer("consumida_por").references(() => usuarios.id),
    confeccionTramoId: integer("confeccion_tramo_id").references(() => otTramos.id, { onDelete: "set null" }),
  },
  (t) => [uniqueIndex("ot_bobinas_orden_numero_uq").on(t.ordenId, t.numero)],
);

export type OtBobina = typeof otBobinas.$inferSelect;

/**
 * Comprobantes registrados contra un presupuesto aceptado. Hoy los emite iPN
 * (o el portal de ARCA) y aca se carga numero, importes y CAE para saber que
 * falta facturar. En la etapa 2 (emision por WSFEv1) los crea la app con
 * origen "arca".
 */
export const comprobantes = pgTable(
  "comprobantes",
  {
    id: serial("id").primaryKey(),
    presupuestoId: integer("presupuesto_id")
      .notNull()
      .references(() => presupuestos.id),
    clienteId: integer("cliente_id")
      .notNull()
      .references(() => clientes.id),
    tipo: text("tipo", { enum: TIPOS_COMPROBANTE }).notNull(),
    puntoVenta: integer("punto_venta").notNull(),
    numero: integer("numero").notNull(),
    fecha: date("fecha", { mode: "string" }).notNull(),
    /** Sin IVA. */
    neto: doublePrecision("neto").notNull(),
    alicuota: doublePrecision("alicuota").notNull().default(ALICUOTAS_IVA[0]),
    iva: doublePrecision("iva").notNull(),
    total: doublePrecision("total").notNull(),
    cae: text("cae"),
    caeVence: date("cae_vence", { mode: "string" }),
    /** Que se facturo: "Anticipo 50 %", "Saldo". */
    detalle: text("detalle"),
    origen: text("origen", { enum: ORIGENES_COMPROBANTE }).notNull().default("ipn"),
    creadoPor: integer("creado_por")
      .notNull()
      .references(() => usuarios.id),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("comprobantes_numero_uq").on(t.tipo, t.puntoVenta, t.numero),
    index("comprobantes_presupuesto_idx").on(t.presupuestoId),
  ],
);

/**
 * Remitos registrados contra una OT (entregas, pueden ser parciales). El
 * documento lo emite iPN o se hace a mano: aca solo queda el numero y lo
 * entregado.
 */
export const remitos = pgTable(
  "remitos",
  {
    id: serial("id").primaryKey(),
    ordenId: integer("orden_id")
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: "cascade" }),
    clienteId: integer("cliente_id")
      .notNull()
      .references(() => clientes.id),
    /** Tal cual lo escribio el otro sistema: "0001-00004521". */
    numero: text("numero").notNull(),
    fecha: date("fecha", { mode: "string" }).notNull(),
    /** Unidades o kg segun el embalaje de la OT. */
    cantidad: doublePrecision("cantidad"),
    kg: doublePrecision("kg"),
    bultos: integer("bultos"),
    transporte: text("transporte"),
    observaciones: text("observaciones"),
    creadoPor: integer("creado_por")
      .notNull()
      .references(() => usuarios.id),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [index("remitos_orden_idx").on(t.ordenId)],
);

/** Categorias de articulos, importadas de iPN. */
export const categorias = pgTable(
  "categorias",
  {
    id: serial("id").primaryKey(),
    nombre: text("nombre").notNull(),
    idExterno: integer("id_externo"),
    activo: boolean("activo").notNull().default(true),
  },
  (t) => [uniqueIndex("categorias_nombre_uq").on(t.nombre)],
);

/**
 * Catalogo de articulos importado de iPN: un articulo por diseno de cada
 * cliente ("NNN-Cliente-NN"). Mientras iPN siga vivo se actualiza con
 * `scripts/importar-articulos-ipn.ts`; despues pasa a ser el catalogo propio.
 */
export const articulos = pgTable(
  "articulos",
  {
    id: serial("id").primaryKey(),
    codigo: text("codigo").notNull(),
    descripcion: text("descripcion").notNull(),
    categoriaId: integer("categoria_id").references(() => categorias.id),
    /** Resuelto por el prefijo numerico del codigo; null si no matchea ningun cliente. */
    clienteId: integer("cliente_id").references(() => clientes.id),
    marca: text("marca"),
    /** Lista "Clientes" de iPN. */
    precioLista: doublePrecision("precio_lista"),
    /** Lista "Ferva - Dema" de iPN. */
    precioLista2: doublePrecision("precio_lista_2"),
    /** Lista "Proveedores" de iPN (insumos que se compran, p. ej. tubos de carton). */
    precioProveedores: doublePrecision("precio_proveedores"),
    idExterno: integer("id_externo"),
    /** Columnas del export que no mapean a nada conocido. */
    atributos: jsonb("atributos").$type<Record<string, string>>().notNull().default({}),
    /**
     * Codigo nuevo que genero el sistema (al guardar una OT o emitir una nota de venta) y que falta dar de alta
     * en iPN. Se marca a mano en /articulos o solo, al importar el catalogo de iPN que ya lo trae.
     */
    pendienteIpn: boolean("pendiente_ipn").notNull().default(false),
    activo: boolean("activo").notNull().default(true),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("articulos_codigo_uq").on(t.codigo),
    index("articulos_cliente_idx").on(t.clienteId),
    index("articulos_categoria_idx").on(t.categoriaId),
  ],
);

/**
 * Foto o boceto de la bolsa con el logo del cliente, adjunta a la OT (una por
 * orden). Se guarda en la base en base64: en Vercel no hay disco persistente
 * y las imagenes son chicas (tope en `src/lib/imagen-ot.ts`).
 */
/** Lo que la sincronizacion leyo de una tarea de Asana la ultima vez (para copiar solo lo que cambia). */
export type LecturaAsana = {
  datos: OtDatos;
  entrega: string;
  codigo: string | null;
  oc: string | null;
  trabajo: string;
  numeroCliente: string | null;
  ubicacion: string;
};

/**
 * Cada tarea de Asana que la sincronizacion vio (src/lib/asana/): la OT que le
 * corresponde, lo que se leyo y los adjuntos ya copiados.
 */
export const asanaTareas = pgTable("asana_tareas", {
  gid: text("gid").primaryKey(),
  ordenId: integer("orden_id")
    .unique()
    .references(() => ordenesTrabajo.id, { onDelete: "set null" }),
  nombre: text("nombre").notNull(),
  /** "Extrusión / B/D Cristal (05 a 40)". */
  ubicacion: text("ubicacion").notNull(),
  /** modified_at de Asana la ultima vez que se proceso. */
  modificadaEn: timestamp("modificada_en", { withTimezone: true }).notNull(),
  lectura: jsonb("lectura").$type<LecturaAsana>(),
  /** gid de los adjuntos de Asana ya copiados (o vistos y salteados). */
  adjuntos: jsonb("adjuntos").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  /** ok | ignorada | error. */
  estado: text("estado").notNull(),
  mensaje: text("mensaje"),
  sincronizadaEn: timestamp("sincronizada_en", { withTimezone: true }).notNull().defaultNow(),
});

/** Estado de la sincronizacion con Asana: una sola fila (id 1). */
export const asanaSincronizacion = pgTable("asana_sincronizacion", {
  id: integer("id").primaryKey(),
  /** Desde cuando se piden los cambios la proxima vez (el inicio de la ultima corrida buena). */
  desde: timestamp("desde", { withTimezone: true }).notNull(),
  corridaEn: timestamp("corrida_en", { withTimezone: true }),
  ok: boolean("ok"),
  resumen: text("resumen"),
});

/**
 * Archivos adjuntos de la OT (PDF, JPG o PNG): el PDF de la OT vieja de Asana,
 * planos, la orden de compra. Contenido en base64, como la muestra.
 */
export const otArchivos = pgTable(
  "ot_archivos",
  {
    id: serial("id").primaryKey(),
    ordenId: integer("orden_id")
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    /** Sacado del contenido (`mimeDeContenido`), no del navegador. */
    mime: text("mime").notNull(),
    tamano: integer("tamano").notNull(),
    datos: text("datos").notNull(),
    /** "asana" para los importados de Asana; null si lo subio alguien. */
    origen: text("origen"),
    creadoPor: integer("creado_por")
      .notNull()
      .references(() => usuarios.id),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [index("ot_archivos_orden_idx").on(t.ordenId)],
);

/** Notas que cualquier usuario con acceso a la OT le agrega (oficina o tablet). No se editan: se borran. */
export const otNotas = pgTable(
  "ot_notas",
  {
    id: serial("id").primaryKey(),
    ordenId: integer("orden_id")
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: "cascade" }),
    autorId: integer("autor_id")
      .notNull()
      .references(() => usuarios.id),
    texto: text("texto").notNull(),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [index("ot_notas_orden_idx").on(t.ordenId, t.id)],
);

export const otImagenes = pgTable(
  "ot_imagenes",
  {
    id: serial("id").primaryKey(),
    ordenId: integer("orden_id")
      .notNull()
      .references(() => ordenesTrabajo.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    mime: text("mime").notNull(),
    /** Bytes del archivo original. */
    tamano: integer("tamano").notNull(),
    /** Contenido en base64. */
    datos: text("datos").notNull(),
    creadoPor: integer("creado_por")
      .notNull()
      .references(() => usuarios.id),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("ot_imagenes_orden_uq").on(t.ordenId)],
);

/**
 * Historial de comprobantes de venta emitidos en iPN (reporte "Detalle de
 * ventas realizadas"), importado con `scripts/importar-ventas-ipn.ts`. Es un
 * archivo de consulta: no mueve saldos ni se edita desde la app. Guarda los
 * datos del cliente tal cual venian, ademas del vinculo, por si el cliente no
 * existe en `clientes`.
 */
export const ventasIpn = pgTable(
  "ventas_ipn",
  {
    id: serial("id").primaryKey(),
    /** "ID operación" de iPN: clave de la importacion (upsert). */
    idOperacion: integer("id_operacion").notNull(),
    idTransaccion: integer("id_transaccion"),
    sucursal: text("sucursal"),
    fecha: date("fecha", { mode: "string" }).notNull(),
    fechaCarga: timestamp("fecha_carga", { mode: "string" }),
    /** RE, FCA, FCB, NCA, NCB, NC, ND... tal cual iPN. */
    tipo: text("tipo").notNull(),
    puntoVenta: integer("punto_venta").notNull(),
    numero: integer("numero").notNull(),
    tipoAsociado: text("tipo_asociado"),
    numeroAsociado: text("numero_asociado"),
    notaVenta: text("nota_venta"),
    clienteId: integer("cliente_id").references(() => clientes.id),
    /** "ID cliente" de iPN; coincide con `clientes.id_externo`. */
    clienteIdIpn: integer("cliente_id_ipn"),
    clienteCodigo: text("cliente_codigo"),
    razonSocial: text("razon_social"),
    documento: text("documento"),
    condicionIva: text("condicion_iva"),
    vendedor: text("vendedor"),
    condicionVenta: text("condicion_venta"),
    condicionEntrega: text("condicion_entrega"),
    listaPrecios: text("lista_precios"),
    vencimiento: date("vencimiento", { mode: "string" }),
    cae: text("cae"),
    /** Importes con signo: las notas de credito vienen en negativo. */
    neto: doublePrecision("neto").notNull(),
    iva105: doublePrecision("iva_105").notNull().default(0),
    iva21: doublePrecision("iva_21").notNull().default(0),
    otros: doublePrecision("otros").notNull().default(0),
    total: doublePrecision("total").notNull(),
    moneda: text("moneda"),
    tipoCambio: doublePrecision("tipo_cambio"),
    usuario: text("usuario"),
    observaciones: text("observaciones"),
    importadoEn: timestamp("importado_en").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("ventas_ipn_operacion_uq").on(t.idOperacion),
    index("ventas_ipn_fecha_idx").on(t.fecha),
    index("ventas_ipn_cliente_idx").on(t.clienteId),
  ],
);

/** Renglones de cada comprobante de `ventas_ipn`. */
export const ventasIpnItems = pgTable(
  "ventas_ipn_items",
  {
    id: serial("id").primaryKey(),
    ventaId: integer("venta_id")
      .notNull()
      .references(() => ventasIpn.id, { onDelete: "cascade" }),
    /** "ID de fila" de iPN: clave de la importacion. */
    idFila: integer("id_fila").notNull(),
    articuloId: integer("articulo_id").references(() => articulos.id),
    idArticuloIpn: integer("id_articulo_ipn"),
    codigo: text("codigo"),
    descripcion: text("descripcion"),
    /** Costo unitario que tenia el articulo en iPN al vender. */
    costo: doublePrecision("costo"),
    cantidad: doublePrecision("cantidad"),
    precioUnitario: doublePrecision("precio_unitario"),
    descuentoUnitario: doublePrecision("descuento_unitario"),
    subtotal: doublePrecision("subtotal"),
    alicuota: doublePrecision("alicuota"),
  },
  (t) => [
    uniqueIndex("ventas_ipn_items_fila_uq").on(t.idFila),
    index("ventas_ipn_items_venta_idx").on(t.ventaId),
    index("ventas_ipn_items_articulo_idx").on(t.articuloId),
  ],
);

/**
 * Notas de venta (el pedido confirmado que antes se hacia en iPN). Salen de un
 * presupuesto; numeracion propia que sigue la de iPN (`PRIMER_NUMERO_NOTA_VENTA`).
 * No es comprobante fiscal. Anular no borra: queda el numero usado.
 */
export const notasVenta = pgTable(
  "notas_venta",
  {
    id: serial("id").primaryKey(),
    puntoVenta: integer("punto_venta").notNull().default(1),
    numero: integer("numero").notNull(),
    presupuestoId: integer("presupuesto_id")
      .notNull()
      .references(() => presupuestos.id),
    clienteId: integer("cliente_id")
      .notNull()
      .references(() => clientes.id),
    fecha: date("fecha", { mode: "string" }).notNull(),
    /** Nombre del vendedor tal cual se imprime ("Gelpi, Delfina"). */
    vendedor: text("vendedor"),
    condicionVenta: text("condicion_venta").notNull(),
    condicionEntrega: text("condicion_entrega").notNull(),
    observaciones: text("observaciones"),
    /** Sin IVA. */
    total: doublePrecision("total").notNull(),
    estado: text("estado", { enum: ESTADOS_NOTA_VENTA }).notNull().default("emitida"),
    creadoPor: integer("creado_por")
      .notNull()
      .references(() => usuarios.id),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
    anuladaEn: timestamp("anulada_en"),
  },
  (t) => [
    uniqueIndex("notas_venta_numero_uq").on(t.puntoVenta, t.numero),
    index("notas_venta_presupuesto_idx").on(t.presupuestoId),
    index("notas_venta_cliente_idx").on(t.clienteId),
  ],
);

export const notasVentaItems = pgTable(
  "notas_venta_items",
  {
    id: serial("id").primaryKey(),
    notaId: integer("nota_id")
      .notNull()
      .references(() => notasVenta.id, { onDelete: "cascade" }),
    orden: integer("orden").notNull(),
    /** Item de origen; queda null si el presupuesto se vuelve a editar. */
    presupuestoItemId: integer("presupuesto_item_id").references(() => presupuestoItems.id, { onDelete: "set null" }),
    codigo: text("codigo"),
    descripcion: text("descripcion").notNull(),
    cantidad: doublePrecision("cantidad").notNull(),
    unidad: text("unidad", { enum: UNIDADES_NOTA_VENTA }).notNull().default("Unid"),
    /** Precio unitario sin IVA. */
    precio: doublePrecision("precio").notNull(),
    subtotal: doublePrecision("subtotal").notNull(),
  },
  (t) => [index("notas_venta_items_nota_idx").on(t.notaId)],
);

/**
 * Pedidos del cotizador del sitio web (gpbolsas.com.ar): bandeja "Pedidos web"
 * de Presupuestos. Guarda lo que eligio el visitante, su contacto y el precio
 * estimado que vio. El vendedor lo convierte en presupuesto (presupuesto_id) o lo descarta.
 */
export const pedidosWeb = pgTable(
  "pedidos_web",
  {
    id: serial("id").primaryKey(),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
    estado: text("estado", { enum: ESTADOS_PEDIDO_WEB }).notNull().default("nuevo"),
    /** Lo que mando el sitio, sin el contacto. */
    pedido: jsonb("pedido").$type<Omit<PedidoWeb, "contacto"> & CondicionPedidoWeb>().notNull(),
    /** Item del motor con el que se cotizo (precarga el editor de presupuestos). */
    entrada: jsonb("entrada").$type<ItemEntrada>().notNull(),
    descripcion: text("descripcion").notNull(),
    resumen: text("resumen").notNull(),
    /** Precio que vio el visitante, + IVA; la condicion va en `pedido` (`condicionDePedido`). */
    precio: doublePrecision("precio").notNull(),
    unidadVenta: text("unidad_venta").notNull(),
    cantidad: doublePrecision("cantidad").notNull(),
    subtotal: doublePrecision("subtotal").notNull(),
    polimero: doublePrecision("polimero").notNull().default(0),
    dolar: doublePrecision("dolar").notNull(),
    parametrosId: integer("parametros_id")
      .notNull()
      .references(() => parametrosCosto.id),
    nombre: text("nombre").notNull(),
    telefono: text("telefono").notNull(),
    empresa: text("empresa"),
    email: text("email"),
    cuit: text("cuit"),
    comentario: text("comentario"),
    presupuestoId: integer("presupuesto_id").references(() => presupuestos.id, { onDelete: "set null" }),
    atendidoPor: integer("atendido_por").references(() => usuarios.id),
    atendidoEn: timestamp("atendido_en"),
    /** "cotizador" (el formulario de /cotizador/) o "asistente" (el chat del sitio). */
    origen: text("origen", { enum: ORIGENES_PEDIDO_WEB }).notNull().default("cotizador"),
    /** Charla del asistente en la que el visitante dejo el pedido. */
    conversacionId: integer("conversacion_id").references(() => asistenteConversaciones.id, { onDelete: "set null" }),
    /**
     * Evento de Managed Agents (sevt_...) del llamado a dejar_pedido: el mismo llamado
     * puede llegar dos veces (reconexion, reinicio) y no tiene que duplicar el pedido.
     */
    eventoAsistente: text("evento_asistente"),
  },
  (t) => [
    index("pedidos_web_estado_idx").on(t.estado, t.creadoEn),
    uniqueIndex("pedidos_web_evento_asistente_idx").on(t.eventoAsistente),
  ],
);

/**
 * Archivos que mando el visitante con el pedido del cotizador: el logo (el archivo
 * original) y la vista previa de la bolsa con el logo. Contenido en base64, como `ot_imagenes`.
 */
export const pedidosWebArchivos = pgTable(
  "pedidos_web_archivos",
  {
    id: serial("id").primaryKey(),
    pedidoId: integer("pedido_id")
      .notNull()
      .references(() => pedidosWeb.id, { onDelete: "cascade" }),
    /** "logo" o "vista" (la bolsa con el logo). */
    tipo: text("tipo", { enum: TIPOS_ARCHIVO_PEDIDO }).notNull(),
    nombre: text("nombre").notNull(),
    /** Tipo segun el contenido (PNG, JPG, WEBP o SVG), no segun lo que dijo el navegador. */
    mime: text("mime").notNull(),
    /** Bytes del archivo. */
    tamano: integer("tamano").notNull(),
    /** Contenido en base64. */
    datos: text("datos").notNull(),
    /** En la vista previa: medida de la bolsa y del logo que eligio el visitante. */
    detalle: text("detalle"),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [index("pedidos_web_archivos_pedido_idx").on(t.pedidoId), index("pedidos_web_archivos_creado_idx").on(t.creadoEn)],
);

/**
 * Charla del asistente virtual del sitio (una sesion de Claude Managed Agents).
 * El navegador guarda el token; la sesion vive en Anthropic y aca queda la copia
 * de lo que se dijo, para la bandeja.
 */
export const asistenteConversaciones = pgTable(
  "asistente_conversaciones",
  {
    id: serial("id").primaryKey(),
    /** Token al azar que guarda el navegador del visitante (no es el id de la sesion). */
    token: text("token").notNull(),
    /** Sesion de Managed Agents (sesn_...); null hasta el primer mensaje. */
    sesionId: text("sesion_id"),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
    actualizadoEn: timestamp("actualizado_en").notNull().defaultNow(),
    /** Mensajes que escribio el visitante (tope por charla). */
    mensajes: integer("mensajes").notNull().default(0),
    /** Pagina del sitio donde se abrio el chat. */
    pagina: text("pagina"),
    /** Por que no sigue: "presupuesto" (tope de gasto), "rechazo", "error"; null = abierta. */
    cierre: text("cierre"),
  },
  (t) => [uniqueIndex("asistente_conversaciones_token_idx").on(t.token), index("asistente_conversaciones_fecha_idx").on(t.actualizadoEn)],
);

export const asistenteMensajes = pgTable(
  "asistente_mensajes",
  {
    id: serial("id").primaryKey(),
    conversacionId: integer("conversacion_id")
      .notNull()
      .references(() => asistenteConversaciones.id, { onDelete: "cascade" }),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
    rol: text("rol", { enum: ROLES_MENSAJE_ASISTENTE }).notNull(),
    texto: text("texto").notNull(),
  },
  (t) => [index("asistente_mensajes_conversacion_idx").on(t.conversacionId, t.id)],
);

/** Chat interno entre usuarios (`src/lib/chat.ts`): `para_id` null = sala general; si no, mensaje directo. */
export const chatMensajes = pgTable(
  "chat_mensajes",
  {
    id: serial("id").primaryKey(),
    autorId: integer("autor_id")
      .notNull()
      .references(() => usuarios.id),
    paraId: integer("para_id").references(() => usuarios.id),
    texto: text("texto").notNull(),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [index("chat_mensajes_para_idx").on(t.paraId, t.id), index("chat_mensajes_autor_idx").on(t.autorId, t.paraId, t.id)],
);

/** Archivo adjunto a un mensaje del chat (uno por mensaje): PDF, JPG o PNG en base64, como los de la OT. */
export const chatArchivos = pgTable(
  "chat_archivos",
  {
    id: serial("id").primaryKey(),
    mensajeId: integer("mensaje_id")
      .notNull()
      .unique()
      .references(() => chatMensajes.id, { onDelete: "cascade" }),
    nombre: text("nombre").notNull(),
    /** Sacado del contenido (`mimeDeContenido`), no del navegador. */
    mime: text("mime").notNull(),
    tamano: integer("tamano").notNull(),
    datos: text("datos").notNull(),
  },
);

/** Hasta que mensaje leyo cada usuario en cada conversacion (`con` = el otro usuario, 0 = sala general). */
export const chatLecturas = pgTable(
  "chat_lecturas",
  {
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    con: integer("con").notNull(),
    ultimoId: integer("ultimo_id").notNull(),
  },
  (t) => [primaryKey({ columns: [t.usuarioId, t.con] })],
);

/** Reaccion con emoji a un mensaje del chat: una por usuario y mensaje (elegir otra la reemplaza). */
export const chatReacciones = pgTable(
  "chat_reacciones",
  {
    mensajeId: integer("mensaje_id")
      .notNull()
      .references(() => chatMensajes.id, { onDelete: "cascade" }),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    emoji: text("emoji").notNull(),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.mensajeId, t.usuarioId] })],
);

/** Dispositivos que reciben notificaciones push. `endpoint` lo da el navegador; un dispositivo es de un solo usuario. */
export const pushSuscripciones = pgTable(
  "push_suscripciones",
  {
    id: serial("id").primaryKey(),
    usuarioId: integer("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull().unique(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    /** Avisa tambien los mensajes de la sala general. */
    general: boolean("general").notNull().default(true),
    creadoEn: timestamp("creado_en").notNull().defaultNow(),
  },
  (t) => [index("push_suscripciones_usuario_idx").on(t.usuarioId)],
);

export { CONDICIONES_IVA, ESTADOS_OT, ESTADOS_PRESUPUESTO };

export type Usuario = typeof usuarios.$inferSelect;
export type PresupuestoEvento = typeof presupuestoEventos.$inferSelect;
export type OtEtapa = typeof otEtapas.$inferSelect;
export type Maquina = typeof maquinas.$inferSelect;
export type Pantalla = typeof pantallas.$inferSelect;
export type OtTramo = typeof otTramos.$inferSelect;
export type Cliente = typeof clientes.$inferSelect;
export type NuevoCliente = typeof clientes.$inferInsert;
export type Vendedor = typeof vendedores.$inferSelect;
export type ComisionCanal = typeof comisionesCanal.$inferSelect;
export type Presupuesto = typeof presupuestos.$inferSelect;
export type PresupuestoItem = typeof presupuestoItems.$inferSelect;
export type CotizacionDolar = typeof cotizacionesDolar.$inferSelect;
export type ParametrosCostoFila = typeof parametrosCosto.$inferSelect;
export type OrdenTrabajo = typeof ordenesTrabajo.$inferSelect;
export type Comprobante = typeof comprobantes.$inferSelect;
export type Remito = typeof remitos.$inferSelect;
export type Categoria = typeof categorias.$inferSelect;
export type Articulo = typeof articulos.$inferSelect;
export type OtImagen = typeof otImagenes.$inferSelect;
export type VentaIpnFila = typeof ventasIpn.$inferSelect;
export type VentaIpnItemFila = typeof ventasIpnItems.$inferSelect;
export type NotaVenta = typeof notasVenta.$inferSelect;
export type NotaVentaItem = typeof notasVentaItems.$inferSelect;
export type HistorialFila = typeof historial.$inferSelect;
export type PedidoWebFila = typeof pedidosWeb.$inferSelect;
export type AsistenteConversacion = typeof asistenteConversaciones.$inferSelect;
export type AsistenteMensaje = typeof asistenteMensajes.$inferSelect;
