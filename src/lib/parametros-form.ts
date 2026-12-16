import { CONDICIONES } from "./pricing/types";
import type { ParametrosUsd, UsdConRecargo } from "./pricing/tarifas";

/**
 * Convierte el formulario de parametros en un ParametrosUsd nuevo.
 *
 * Solo se aceptan las claves que ya existen en los parametros anteriores (mas
 * las filas nuevas de confeccion y adicionales), para que un formulario
 * manipulado no pueda inyectar nombres de tarifa inesperados.
 * Los porcentajes se escriben como % en pantalla (3 = 3%) y se guardan como
 * fraccion (0.03).
 */

export type ResultadoForm =
  | { ok: true; datos: ParametrosUsd; dolarModo: "bna" | "manual"; dolarManual: number; motivo: string }
  | { ok: false; errores: Record<string, string> };

type Getter = (clave: string) => string | null;

function numero(texto: string | null): number | null {
  if (texto === null) return null;
  const t = texto.trim().replace(/\s/g, "").replace(",", ".");
  if (t === "" || !/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Number(t);
}

export function parametrosDesdeFormulario(
  get: Getter,
  anterior: ParametrosUsd,
): ResultadoForm {
  const errores: Record<string, string> = {};

  /** Numero obligatorio; min opcional. Registra el error por clave del campo. */
  const req = (clave: string, etiqueta: string, min?: number, max?: number): number => {
    const n = numero(get(clave));
    if (n === null) {
      errores[clave] = `${etiqueta}: ingresá un número.`;
      return 0;
    }
    if (min !== undefined && n < min) errores[clave] = `${etiqueta}: no puede ser menor a ${min}.`;
    if (max !== undefined && n > max) errores[clave] = `${etiqueta}: no puede ser mayor a ${max}.`;
    return n;
  };
  const pct = (clave: string, etiqueta: string, min = 0, max = 1000) =>
    req(clave, etiqueta, min, max) / 100;
  const usd = (prefijo: string, etiqueta: string): UsdConRecargo => ({
    usd: req(`${prefijo}.usd`, `${etiqueta} (USD)`, 0),
    recargo: pct(`${prefijo}.rec`, `${etiqueta} (recargo)`, 0, 100),
  });

  const motivo = (get("motivo") ?? "").trim();
  if (motivo.length < 3) errores.motivo = "Indicá el motivo del cambio (queda en el historial).";

  const modo = get("dolarModo") === "manual" ? "manual" : "bna";
  const dolarManual = req("dolarManual", "Dólar manual", 1);

  const materialUsd: Record<string, UsdConRecargo> = {};
  for (const k of Object.keys(anterior.materialUsd)) materialUsd[k] = usd(`mat.${k}`, `Material ${k}`);

  const recicladoVsBD: Record<string, number> = {};
  for (const k of Object.keys(anterior.recicladoVsBD)) {
    recicladoVsBD[k] = pct(`rec.${k}`, `Reciclado ${k}`, -100, 100);
  }

  const coefMaterial: Record<string, number> = {};
  for (const k of Object.keys(anterior.coefMaterial)) {
    coefMaterial[k] = req(`coef.${k}`, `Coeficiente ${k}`, 0.0001, 1);
  }

  const impresionUsd: Record<number, UsdConRecargo> = {};
  for (const k of Object.keys(anterior.impresionUsd)) {
    impresionUsd[Number(k)] = usd(`imp.${k}`, `Impresión ${k} color(es)`);
  }

  const masterUsd: Record<string, UsdConRecargo> = {};
  for (const k of Object.keys(anterior.masterUsd)) masterUsd[k] = usd(`master.${k}`, `Master ${k}`);

  const filasPesos = (
    prefijo: "conf" | "adic",
    previas: Record<string, number>,
    etiqueta: string,
  ): Record<string, number> => {
    const out: Record<string, number> = {};
    for (const k of Object.keys(previas)) {
      if (get(`quitar.${prefijo}.${k}`) === "on") continue;
      out[k] = req(`${prefijo}.${k}`, `${etiqueta} ${k}`, 0);
    }
    const nombre = (get(`${prefijo}Nueva.nombre`) ?? "").trim();
    const valorNuevo = get(`${prefijo}Nueva.valor`);
    if (nombre !== "") {
      if (nombre.length > 40) errores[`${prefijo}Nueva.nombre`] = "El nombre es demasiado largo.";
      else if (nombre in out) errores[`${prefijo}Nueva.nombre`] = `Ya existe "${nombre}".`;
      const v = numero(valorNuevo);
      if (v === null || v < 0) errores[`${prefijo}Nueva.valor`] = "Ingresá el importe de la fila nueva.";
      else out[nombre] = v;
    }
    return out;
  };

  const multUnidad = {} as ParametrosUsd["multUnidad"];
  const multKg = {} as ParametrosUsd["multKg"];
  for (const c of CONDICIONES) {
    multUnidad[c] = req(`multU.${c}`, `Multiplicador por unidad (${c})`, 0.01, 10);
    multKg[c] = req(`multK.${c}`, `Multiplicador por kg (${c})`, 0.01, 10);
  }

  const datos: ParametrosUsd = {
    costoFijo: pct("costoFijo", "Costo fijo", 0, 100),
    ivaMaterial: req("ivaMaterial", "IVA sobre material", 1, 2),
    pegadoPor1000u: req("pegado", "Pegado manual", 0),
    coefMaterial,
    materialUsd,
    recicladoVsBD,
    fasonMenos20: usd("fasonMenos20", "Fasón hasta 20 cm"),
    fasonMas20: usd("fasonMas20", "Fasón más de 20 cm"),
    impresionUsd,
    masterUsd,
    pegaComunUsd: usd("pega.comun", "Pega común"),
    pegaInviolableUsd: usd("pega.inv", "Pega inviolable"),
    polimeroCm2: usd("polimero", "Polímero por cm²"),
    confeccionPor1000u: filasPesos("conf", anterior.confeccionPor1000u, "Confección"),
    adicionalPesos: filasPesos("adic", anterior.adicionalPesos, "Adicional"),
    multUnidad,
    multKg,
  };

  if (Object.keys(errores).length > 0) return { ok: false, errores };
  return { ok: true, datos, dolarModo: modo, dolarManual, motivo };
}

/** Inversa para mostrar: valores de ParametrosUsd como texto de formulario. */
export function porcentajeATexto(fraccion: number): string {
  return String(Math.round(fraccion * 10000) / 100);
}
