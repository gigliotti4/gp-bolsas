/**
 * Historial de cambios de presupuestos y OT: quien hizo que y, al editar, que
 * campos cambiaron (antes -> despues). Puro: lo usan las actions (server) y los
 * tests. Los valores se guardan ya formateados como texto, asi el historial se
 * lee igual aunque cambien las etiquetas o los calculos despues.
 */

export const ENTIDADES_HISTORIAL = ["presupuesto", "ot"] as const;
export type EntidadHistorial = (typeof ENTIDADES_HISTORIAL)[number];

export const ACCIONES_HISTORIAL = [
  "crear",
  "editar",
  "estado",
  "nota",
  "nota_venta",
  "factura",
  "produccion",
  "etapa",
  "imagen",
  "archivo",
  "remito",
  "transporte",
  "conciliacion",
] as const;
export type AccionHistorial = (typeof ACCIONES_HISTORIAL)[number];

export const ETIQUETA_ACCION_HISTORIAL: Record<AccionHistorial, string> = {
  crear: "Creación",
  editar: "Edición",
  estado: "Estado",
  nota: "Nota",
  nota_venta: "Nota de venta",
  factura: "Facturación",
  produccion: "Producción",
  etapa: "Etapa",
  imagen: "Muestra",
  archivo: "Archivo",
  remito: "Remito",
  transporte: "Transporte",
  conciliacion: "Conciliación",
};

export const ETIQUETA_ENTIDAD_HISTORIAL: Record<EntidadHistorial, string> = { presupuesto: "Presupuesto", ot: "OT" };

export type CambioHistorial = { campo: string; antes: string; despues: string };

/** Tope de cambios por registro: una edicion que reemplaza todo no llena la base. */
export const MAX_CAMBIOS = 150;

type Primitivo = string | number | boolean | null | undefined;

/** Aplana un objeto anidado: { a: { b: 1 }, c: [x, y] } -> { "a.b": 1, "c.1": x, "c.2": y }. */
export function aplanar(valor: unknown, prefijo = "", salida: Record<string, Primitivo> = {}): Record<string, Primitivo> {
  if (Array.isArray(valor)) {
    if (valor.length === 0 && prefijo) salida[prefijo] = null;
    valor.forEach((v, i) => aplanar(v, prefijo ? `${prefijo}.${i + 1}` : String(i + 1), salida));
  } else if (valor !== null && typeof valor === "object" && !(valor instanceof Date)) {
    for (const [k, v] of Object.entries(valor)) aplanar(v, prefijo ? `${prefijo}.${k}` : k, salida);
  } else if (prefijo) {
    salida[prefijo] = valor instanceof Date ? valor.toISOString().slice(0, 10) : (valor as Primitivo);
  }
  return salida;
}

const numeroAr = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 4 });

/** Texto para mostrar un valor: vacio = "—", booleanos Si/No, numeros a la argentina. */
export function textoValor(v: Primitivo): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "number") return Number.isFinite(v) ? numeroAr.format(v) : "—";
  const s = v.trim();
  return s === "" ? "—" : s;
}

const SECCIONES: Record<string, string> = {
  extrusion: "Extrusión",
  impresion: "Impresión",
  confeccion: "Confección",
  embalaje: "Embalaje",
  rendimientos: "Rendimientos",
  transporte: "Transporte",
  remitente: "Remitente",
  destinatario: "Destinatario",
  tintas: "Tinta",
};

/** "colorFilm" -> "Color film"; "kgPorHora" -> "Kg por hora". */
export function humanizar(clave: string): string {
  const palabras = clave.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return palabras.charAt(0).toUpperCase() + palabras.slice(1);
}

/** Etiqueta de un campo aplanado: primero el diccionario; si no, "Seccion · Campo". */
export function etiquetaCampo(ruta: string, etiquetas: Record<string, string> = {}): string {
  if (etiquetas[ruta]) return etiquetas[ruta];
  return ruta
    .split(".")
    .map((parte) => (/^\d+$/.test(parte) ? parte : (SECCIONES[parte] ?? etiquetas[parte] ?? humanizar(parte))))
    .join(" · ");
}

/**
 * Campos que cambiaron entre dos objetos (anidados o no). Vacio, null y
 * undefined cuentan como lo mismo, asi agregar un campo opcional sin valor no
 * aparece como cambio.
 */
export function diferencias(
  antes: unknown,
  despues: unknown,
  opciones: { etiquetas?: Record<string, string>; prefijo?: string; ignorar?: readonly string[] } = {},
): CambioHistorial[] {
  const a = aplanar(antes);
  const d = aplanar(despues);
  const claves = [...new Set([...Object.keys(a), ...Object.keys(d)])];
  const salida: CambioHistorial[] = [];
  for (const k of claves) {
    if (opciones.ignorar?.some((i) => k === i || k.startsWith(`${i}.`))) continue;
    const ta = textoValor(a[k]);
    const td = textoValor(d[k]);
    if (ta === td) continue;
    const campo = etiquetaCampo(k, opciones.etiquetas);
    salida.push({ campo: opciones.prefijo ? `${opciones.prefijo} · ${campo}` : campo, antes: ta, despues: td });
  }
  return salida;
}

// --- Presupuestos -------------------------------------------------------------

export type PresupuestoParaHistorial = {
  cliente: string;
  condicion: string;
  conFactura: boolean;
  cobraPolimero: boolean;
  validezDias: number;
  notas: string | null;
  dolar: number;
  items: {
    descripcion: string | null;
    codigoInterno: string | null;
    cantidad: number | null;
    precio: number;
    entrada: object;
  }[];
};

const ETIQUETAS_PRESUPUESTO: Record<string, string> = {
  cliente: "Cliente",
  condicion: "Condición",
  conFactura: "Con factura",
  cobraPolimero: "Cobrar polímero",
  metros: "Metros a producir",
  "polimero.ancho": "Polímero · Ancho del diseño",
  "polimero.largo": "Polímero · Largo del diseño",
  validezDias: "Validez (días)",
  notas: "Notas",
  dolar: "Dólar",
  descripcion: "Descripción",
  codigoInterno: "Código interno",
  cantidad: "Cantidad",
  precio: "Precio",
  unidadVenta: "Unidad de venta",
  masterPct: "Master",
  colorMaster: "Color del master",
  margen: "Margen",
  extra: "Extra ($)",
  metrosBobina: "Metros por bobina",
  abiertoMedio: "Abierta al medio",
  rinon: "Riñón",
  aclaracion: "Aclaración",
};

const redondeo2 = (n: number) => Math.round(n * 100) / 100;

/** Cambios de un presupuesto al editarlo: cabecera e items (comparados por posicion). */
export function cambiosPresupuesto(antes: PresupuestoParaHistorial, despues: PresupuestoParaHistorial): CambioHistorial[] {
  const { items: ia, ...ca } = antes;
  const { items: id, ...cd } = despues;
  const salida = diferencias({ ...ca, dolar: redondeo2(ca.dolar) }, { ...cd, dolar: redondeo2(cd.dolar) }, { etiquetas: ETIQUETAS_PRESUPUESTO });
  for (let i = 0; i < Math.max(ia.length, id.length); i++) {
    const a = ia[i];
    const d = id[i];
    const prefijo = `Ítem ${i + 1}`;
    if (!a) salida.push({ campo: prefijo, antes: "—", despues: `Agregado: ${textoValor(d.descripcion)}` });
    else if (!d) salida.push({ campo: prefijo, antes: textoValor(a.descripcion), despues: "Quitado" });
    else {
      const plano = (x: (typeof ia)[number]) => ({
        descripcion: x.descripcion,
        codigoInterno: x.codigoInterno,
        cantidad: x.cantidad,
        precio: redondeo2(x.precio),
        ...x.entrada,
      });
      salida.push(...diferencias(plano(a), plano(d), { etiquetas: ETIQUETAS_PRESUPUESTO, prefijo }));
    }
  }
  return salida.slice(0, MAX_CAMBIOS);
}

// --- OT -----------------------------------------------------------------------

export type OtParaHistorial = {
  cliente: string;
  oc: string | null;
  trabajo: string;
  codigoInterno: string | null;
  fechaEntrega: string;
  datos: object;
};

const ETIQUETAS_OT: Record<string, string> = {
  cliente: "Cliente",
  oc: "OC",
  trabajo: "Trabajo",
  codigoInterno: "Código interno",
  fechaEntrega: "Fecha de entrega",
  "extrusion.pctLineal": "Extrusión · % lineal",
  "extrusion.pctMaster": "Extrusión · % master",
  "extrusion.mtsPorBobina": "Extrusión · Metros por bobina",
  "impresion.tacoReg": "Impresión · Taco de registro",
  "impresion.tacoGp": "Impresión · Taco GP",
  "impresion.infoAdic": "Impresión · Info adicional",
  "confeccion.troquelManual": "Confección · Troquel manual",
  prioridad: "Prioridad",
  "extrusion.kgPedido": "Extrusión · Kg pedido",
  "extrusion.codigoMaterial": "Extrusión · Código del material",
  "extrusion.codigoLineal": "Extrusión · Código del lineal",
  "extrusion.masterColor": "Extrusión · Master color",
  "extrusion.codigoMaster": "Extrusión · Código del master",
  "extrusion.nota": "Extrusión · Nota",
  "impresion.maquina": "Impresión · Máquina",
  "impresion.nota": "Impresión · Nota",
  "confeccion.nota": "Confección · Nota",
};

/** Cambios de una OT al editarla: cabecera y todos los datos de la planilla. */
export function cambiosOt(antes: OtParaHistorial, despues: OtParaHistorial): CambioHistorial[] {
  const plano = (o: OtParaHistorial) => {
    const { datos, ...cabecera } = o;
    return { ...cabecera, ...datos };
  };
  return diferencias(plano(antes), plano(despues), { etiquetas: ETIQUETAS_OT }).slice(0, MAX_CAMBIOS);
}

/** Resumen de una edicion: "Editó el presupuesto (3 cambios)". */
export function resumenEdicion(que: string, cambios: readonly CambioHistorial[]): string {
  if (cambios.length === 0) return `Guardó ${que} sin cambios`;
  return `Editó ${que} (${cambios.length} ${cambios.length === 1 ? "cambio" : "cambios"})`;
}
