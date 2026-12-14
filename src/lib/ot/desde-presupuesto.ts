import { perforacionDe, tipoDe } from "@/lib/descripcion-item";
import { categoriaDe, type ItemEntrada, type ResultadoItem } from "@/lib/pricing/types";
import { fechaEntregaDefecto } from "./formato";
import { datosVacios, type OrdenPayload } from "./input";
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

function colorFilm(colorMaster: string): ColorFilm | null {
  switch (colorMaster) {
    case "Bco":
      return "Blanco";
    case "Cristal":
    case "Natural":
    case "Negro":
      return colorMaster;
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
  d.extrusion.color = colorFilm(e.colorMaster);
  d.extrusion.bobinaTipo = bobinaTipo(e);
  if (bobina && e.metrosBobina) d.extrusion.mtsPorBobina = e.metrosBobina;
  if (o.cantidad !== null && o.cantidad > 0) {
    d.extrusion.metros =
      e.unidadVenta === "Unid"
        ? bobina && e.metrosBobina
          ? o.cantidad * e.metrosBobina
          : (o.cantidad * e.largo) / 100
        : o.resultado.kgPor1000m > 0
          ? (o.cantidad / o.resultado.kgPor1000m) * 1000
          : 0;
  }

  d.impresion.colores = Math.min(e.colores, 6);
  d.impresion.caras = e.caras === 2 ? 2 : 1;
  d.impresion.cilindro = e.largo > 0 && e.colores > 0 ? e.largo : null;
  d.confeccion.largo = e.largo > 0 && e.colores === 0 ? e.largo : null;
  d.impresion.posturas = 1;
  d.impresion.postura = e.colores === 0 ? "Sin Impresión" : null;

  // Tubo y Lamina como adicional son de items viejos: describen el tipo, no una confeccion.
  if (adic === "Lateral" || adic === "Camiseta") d.confeccion.tipo = "Lateral";
  else if (adic === "Troquelado") d.confeccion.tipo = "Troquelado";
  else if (adic === "Fondo" || adic === "Fondo S/Soldar") d.confeccion.tipo = "Fondo";
  else if (bobina || (e.confeccion === "" && (adic === "" || adic === "Tubo" || adic === "Lamina"))) d.confeccion.tipo = "Sin Confeccion";
  else d.confeccion.tipo = "Fondo";

  if (tipo === "Ab 1 Lado") d.confeccion.abierto = "1/Lado";
  if (e.confeccion === "Ab/Medio") d.confeccion.abierto = "Medio";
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
