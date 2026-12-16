import { perforacionDe, tipoDe } from "@/lib/descripcion-item";
import { categoriaDe, type ItemEntrada, type ResultadoItem } from "@/lib/pricing/types";
import { fechaEntregaDefecto } from "./formato";
import { datosVacios, ordenSchema, type OrdenPayload } from "./input";
import { BOBINA_TIPOS, type BobinaTipo, type ColorFilm, type MaterialOt } from "./opciones";

/** Lo que hace falta de un item de presupuesto para precargar una OT. */
export type OrigenPresupuesto = {
  presupuestoId: number;
  presupuestoItemId: number;
  clienteId: number;
  descripcion: string | null;
  codigoInterno: string | null;
  cantidad: number | null;
  entrada: ItemEntrada;
  resultado: Pick<ResultadoItem, "kgPor1000m" | "unidPor1000m">;
};

/** OT en blanco para cargar a mano. */
export function otVacia(hoy: Date, clienteId = 0): OrdenPayload {
  return {
    clienteId,
    presupuestoId: null,
    presupuestoItemId: null,
    oc: "",
    trabajo: "",
    codigoInterno: "",
    fechaEntrega: fechaEntregaDefecto(hoy),
    datos: datosVacios(),
  };
}

function materialOt(material: string): MaterialOt | null {
  if (material === "B/D" || material === "A/D" || material === "P/P") return material;
  if (material.startsWith("Rec")) return "B/D Rec";
  return null;
}

/** Color del film. Sin master el film sale del color del material: el A/D es natural y el resto cristal. */
function colorFilm(colorMaster: string, material: string): ColorFilm | null {
  switch (colorMaster) {
    case "Bco":
      return "Blanco";
    case "Cristal":
    case "Natural":
    case "Negro":
    case "Color":
      return colorMaster;
    case "":
      return material === "A/D" ? "Natural" : "Cristal";
    default:
      return null;
  }
}

function bobinaTipo(e: ItemEntrada): BobinaTipo {
  const tipo = tipoDe(e);
  if (e.confeccion === "C/Fuelle Americ") return "F/Americ";
  if (tipo === "Ab 1 Lado") return "Ab 1/Lado";
  if (tipo === "Lamina") return "Lamina";
  const fuelle = e.fuelle !== undefined ? String(e.fuelle) : "";
  if ((BOBINA_TIPOS as readonly string[]).includes(fuelle)) return fuelle as BobinaTipo;
  return "Tubo";
}

/**
 * Precarga una OT con los datos tecnicos de un item de presupuesto. Supuestos:
 * el ancho del presupuesto ya incluye el fuelle (= medida del film); el largo
 * de la bolsa pasa a ser el cilindro con 1 postura si se imprime, o el largo
 * de confeccion si no (una bobina sin largo no tiene ninguno); los metros salen de la cantidad pedida (por unidad:
 * cantidad x largo, o x metros por bobina; por kg: con los kg cada 1000 m del
 * cotizador). El usuario revisa todo en el editor antes de guardar.
 */
export function otDesdePresupuesto(o: OrigenPresupuesto, hoy: Date): OrdenPayload {
  const e = o.entrada;
  const ot = otVacia(hoy, o.clienteId);
  const d = ot.datos;
  const bobina = categoriaDe(e) === "bobina";
  const tipo = tipoDe(e);
  const adic = e.adicional;

  ot.presupuestoId = o.presupuestoId;
  ot.presupuestoItemId = o.presupuestoItemId;
  ot.trabajo = o.descripcion?.trim() || `${e.largo > 0 ? `${e.ancho}x${e.largo}` : e.ancho} ${e.micrones} mic`;
  ot.codigoInterno = o.codigoInterno ?? "";
  d.descripcionMaterial = [e.material, `${e.micrones} mic`, e.colorMaster].filter(Boolean).join(" ");

  d.extrusion.medida = e.ancho;
  d.extrusion.micronaje = e.micrones;
  d.extrusion.material = materialOt(e.material);
  d.extrusion.pctMaster = Math.round(e.masterPct * 10000) / 100;
  d.extrusion.color = colorFilm(e.colorMaster, e.material);
  d.extrusion.bobinaTipo = bobinaTipo(e);
  if (bobina && e.metrosBobina) d.extrusion.mtsPorBobina = e.metrosBobina;
  const porAncho = !bobina && e.abiertoMedio ? 2 : 1;
  if (o.cantidad !== null && o.cantidad > 0) {
    const metros =
      e.unidadVenta === "Unid"
        ? bobina && e.metrosBobina
          ? o.cantidad * e.metrosBobina
          : (o.cantidad * e.largo) / 100 / porAncho
        : o.resultado.kgPor1000m > 0
          ? (o.cantidad / o.resultado.kgPor1000m) * 1000
          : 0;
    // Metros enteros: por kg la cuenta da decimales (1086,96 m).
    d.extrusion.metros = Math.round(metros);
  }

  d.impresion.colores = Math.min(e.colores, 6);
  d.impresion.caras = e.caras === 2 ? 2 : 1;
  d.impresion.cilindro = e.largo > 0 && e.colores > 0 ? e.largo : null;
  d.confeccion.largo = e.largo > 0 && e.colores === 0 ? e.largo : null;
  d.impresion.posturas = 1;
  d.impresion.postura = e.colores === 0 ? "Sin Impresión" : null;

  // Tubo y Lamina como adicional son de items viejos: describen el tipo, no una confeccion.
  if (adic === "Lateral") d.confeccion.tipo = "Lateral";
  else if (adic === "Camiseta") d.confeccion.tipo = "Camiseta";
  else if (adic === "Troquelado") d.confeccion.tipo = "Troquelado";
  else if (adic === "Fondo S/Soldar") d.confeccion.tipo = "Fondo Sin Soldar";
  else if (adic === "Fondo") d.confeccion.tipo = "Fondo";
  else if (bobina || (e.confeccion === "" && (adic === "" || adic === "Tubo" || adic === "Lamina"))) d.confeccion.tipo = "Sin Confeccion";
  else d.confeccion.tipo = "Fondo";

  if (tipo === "Ab 1 Lado") d.confeccion.abierto = "1/Lado";
  if (e.confeccion === "Ab/Medio" || porAncho === 2) d.confeccion.abierto = "Medio";
  // Extras de confeccion del item; los adicionales combinados son de items viejos.
  if (e.refilado || e.confeccion === "Ab 1/L+Ref 4cm" || adic === "Refilado") d.confeccion.refilado = "4 Cm";
  const perforacion = perforacionDe(e);
  if (perforacion) d.confeccion.perforacion = perforacion;
  else if (/Perf/i.test(adic) || adic.startsWith("UP-")) d.confeccion.perforacion = "Circulo";
  if (e.pega === "Comun" || adic === "P01 (Comun)" || adic === "UP-P01") d.confeccion.adhesivo = "Comun";
  if (e.pega === "Inviolable" || adic === "P02 (Invio)" || adic === "UP-P02") d.confeccion.adhesivo = "Inviolable";
  if (e.ultrasonido || /Ultra/i.test(adic) || adic.startsWith("UP-")) d.confeccion.ultrasonido = "Si";
  // La OT no tiene casillero de solapa: va en observaciones.
  if (e.solapa) d.observaciones = "Con solapa";
  if (adic === "Troquelado" || adic === "Camiseta") d.confeccion.troquelado = "Si";

  d.embalaje.tipo = bobina ? "Bob" : "Bolsa";

  return ot;
}

/**
 * OT que se crea sola al emitir la nota de venta, para un renglon que sale de
 * un item: precargada del presupuesto y con la cantidad de la nota (si esta en
 * la misma unidad en que se cotizo). Si la precarga no alcanza para una OT
 * valida, devuelve el motivo y la OT se carga a mano desde el presupuesto.
 */
export function otDesdeNotaVenta(
  o: OrigenPresupuesto,
  renglon: { cantidad: number; unidad: "Unid" | "Kg"; codigo: string | null; descripcion: string },
  hoy: Date,
): { ok: true; orden: OrdenPayload } | { ok: false; motivo: string } {
  const cantidad = renglon.unidad === o.entrada.unidadVenta ? renglon.cantidad : o.cantidad;
  const orden = otDesdePresupuesto({ ...o, cantidad, codigoInterno: renglon.codigo ?? o.codigoInterno }, hoy);
  if (!o.descripcion?.trim()) orden.trabajo = renglon.descripcion.slice(0, 200);
  const r = ordenSchema.safeParse(orden);
  return r.success ? { ok: true, orden: r.data } : { ok: false, motivo: r.error.issues[0]?.message ?? "faltan datos" };
}
