import type { OtCalculo } from "./calculo";
import { colorFilmTexto, formatearMinutos, medidaTexto, tintasTexto } from "./formato";
import type { OtDatos } from "./input";
import type { Sector } from "./opciones";

/**
 * Ficha tecnica que ve cada sector en la tablet: solo lo que necesita para
 * trabajar, tomado de los datos y el calculo congelado de la OT.
 */

const n0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const sd = (v: string | number | null) => (v === null || v === "" ? "—" : String(v));
const kg = (v: number) => `${n2.format(v)} kg`;

/** Renglones optativos del Excel nuevo (prioridad, codigos, nota del sector): solo si estan cargados. */
function extras(filas: [string, string | null | undefined | false][]): [string, string][] {
  return filas.filter((f): f is [string, string] => typeof f[1] === "string" && f[1].trim() !== "");
}

export function fichaSector(d: OtDatos, c: OtCalculo, sector: Sector): [string, string][] {
  const urgente: [string, string][] = d.prioridad === "Urgente" ? [["Prioridad", "URGENTE"]] : [];
  return [...urgente, ...fichaBase(d, c, sector), ...extrasSector(d, sector)];
}

function extrasSector(d: OtDatos, sector: Sector): [string, string][] {
  const e = d.extrusion;
  switch (sector) {
    case "extrusion":
      return extras([
        ["Kg pedido", e.kgPedido ? kg(e.kgPedido) : null],
        ["Código del material", e.codigoMaterial],
        ["Código del lineal", e.codigoLineal],
        ["Master color", [e.masterColor, e.codigoMaster && `cód. ${e.codigoMaster}`].filter(Boolean).join(" · ")],
        ["Nota", e.nota],
      ]);
    case "impresion":
      return extras([
        ["Máquina", d.impresion.maquina],
        ["Nota", d.impresion.nota],
      ]);
    case "confeccion":
      return extras([["Nota", d.confeccion.nota]]);
  }
}

function fichaBase(d: OtDatos, c: OtCalculo, sector: Sector): [string, string][] {
  switch (sector) {
    case "extrusion":
      return [
        ["Máquina", sd(d.extrusion.maquina)],
        ["Ancho de film × micronaje", `${n2.format(d.extrusion.medida)} cm × ${n0.format(d.extrusion.micronaje)} mic`],
        ["Metros", `${n0.format(d.extrusion.metros)} m${d.extrusion.mtsPorBobina ? ` · ${n0.format(d.extrusion.mtsPorBobina)} m/bob` : ""}`],
        ["Material", `${sd(d.extrusion.material)} · ${sd(colorFilmTexto(d.extrusion))} · ${sd(d.extrusion.bobinaTipo)}`],
        ["Tratado", sd(d.extrusion.tratado)],
        ["Kg totales", kg(c.kgTotal)],
        ["Material / lineal / master", `${n1.format(c.kgMaterial)} / ${n1.format(c.kgLineal)} / ${n2.format(c.kgMaster)} kg`],
        ["Grado master", sd(d.extrusion.gradoMaster)],
        ["Bobinas", c.totalBobinas > 0 ? `${n1.format(c.totalBobinas)} · ${kg(c.kgPorBobina)} c/u` : "—"],
        ["Tiempo estimado", formatearMinutos(c.tiempoExtrusionMin)],
      ];
    case "impresion":
      return [
        ["Cilindro", d.impresion.cilindro ? `${n2.format(d.impresion.cilindro)} cm` : "—"],
        ["Bolsas por vuelta", d.impresion.posturas === null ? "Continuo" : String(d.impresion.posturas)],
        ["Colores / caras", `${d.impresion.colores} / ${d.impresion.caras}`],
        ["Colores", tintasTexto(d.impresion)],
        ["Caras iguales", sd(d.impresion.carasIguales)],
        ["Postura", sd(d.impresion.postura)],
        [
          "Marcas",
          [
            d.impresion.tacoReg && "Taco Reg",
            d.impresion.tacoGp && "Taco GP",
            d.impresion.infoAdic && "Info adic.",
            d.impresion.abierto1Lado && "Ab 1/Lado",
            d.impresion.refilado && "Refilado",
            d.impresion.otros && "Otros",
          ]
            .filter(Boolean)
            .join(", ") || "—",
        ],
        ["Metros a imprimir", `${n0.format(d.extrusion.metros)} m`],
        ["Bobinas", c.totalBobinas > 0 ? `${n1.format(c.totalBobinas)} · ${kg(c.kgPorBobina)} c/u` : "—"],
        ["Montaje + impresión", `${formatearMinutos(c.tiempoMontadoMin)} + ${formatearMinutos(c.tiempoImpresionMin)}`],
        ["Tiempo estimado", formatearMinutos(c.tiempoImpresionTotalMin)],
      ];
    case "confeccion":
      return [
        ["Tipo", d.confeccion.tipo],
        ["Medida final", medidaTexto(d, c)],
        ["Bolsas aprox.", c.bolsasAprox > 0 ? n0.format(c.bolsasAprox) : "—"],
        ["Abierto / refilado", `${sd(d.confeccion.abierto)} / ${sd(d.confeccion.refilado)}`],
        ["Perforación / adhesivo", `${sd(d.confeccion.perforacion)} / ${sd(d.confeccion.adhesivo)}`],
        ["Ultrasonido / troquelado", `${sd(d.confeccion.ultrasonido)} / ${sd(d.confeccion.troquelado)}`],
        ["Troquel manual", sd(d.confeccion.troquelManual)],
        ["Pista", d.confeccion.pista],
        ["Paquete individual", `${n0.format(d.rendimientos.unidPaqueteInd)} u · ${kg(c.kgPorPaqueteInd)}`],
        ["Paquete grande", `${n0.format(d.rendimientos.unidPaqueteGde)} u · ${n1.format(c.totalPaquetesGde)} paq.`],
        ["Funda / pallet", `${sd(d.embalaje.funda)} · ${sd(d.embalaje.fundaMedida)} / ${sd(d.embalaje.pallet)}`],
        ["Tiempo estimado", formatearMinutos(c.tiempoConfeccionMin)],
      ];
  }
}

/** Dato principal del sector para la tarjeta de la cola: "320 kg", "4.000 m", "10.000 bolsas". */
export function datoClaveSector(d: OtDatos, c: OtCalculo, sector: Sector): string {
  switch (sector) {
    case "extrusion":
      return kg(c.kgTotal);
    case "impresion":
      return `${n0.format(d.extrusion.metros)} m · ${d.impresion.colores} col.`;
    case "confeccion":
      return c.bolsasAprox > 0 ? `${n0.format(c.bolsasAprox)} bolsas` : kg(c.kgTotal);
  }
}
