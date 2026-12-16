import { describe, expect, it } from "vitest";
import { parametrosDesdeFormulario, porcentajeATexto } from "./parametros-form";
import { PARAMETROS_USD_DEFECTO as P } from "./pricing/tarifas";
import { CONDICIONES } from "./pricing/types";

/** Arma un formulario completo con los valores actuales, como lo muestra la pantalla. */
function formularioActual(): Record<string, string> {
  const f: Record<string, string> = {
    motivo: "Actualizacion de prueba",
    dolarModo: "bna",
    dolarManual: "1645",
    costoFijo: porcentajeATexto(P.costoFijo),
    ivaMaterial: String(P.ivaMaterial),
    pegado: String(P.pegadoPor1000u),
  };
  const par = (pre: string, v: { usd: number; recargo: number }) => {
    f[`${pre}.usd`] = String(v.usd);
    f[`${pre}.rec`] = porcentajeATexto(v.recargo);
  };
  for (const [k, v] of Object.entries(P.materialUsd)) par(`mat.${k}`, v);
  for (const [k, v] of Object.entries(P.recicladoVsBD)) f[`rec.${k}`] = porcentajeATexto(v);
  for (const [k, v] of Object.entries(P.coefMaterial)) f[`coef.${k}`] = String(v);
  for (const [k, v] of Object.entries(P.impresionUsd)) par(`imp.${k}`, v);
  for (const [k, v] of Object.entries(P.masterUsd)) par(`master.${k}`, v);
  par("fasonMenos20", P.fasonMenos20);
  par("fasonMas20", P.fasonMas20);
  par("pega.comun", P.pegaComunUsd);
  par("pega.inv", P.pegaInviolableUsd);
  par("polimero", P.polimeroCm2!);
  for (const [k, v] of Object.entries(P.confeccionPor1000u)) f[`conf.${k}`] = String(v);
  for (const [k, v] of Object.entries(P.adicionalPesos)) f[`adic.${k}`] = String(v);
  for (const c of CONDICIONES) {
    f[`multU.${c}`] = String(P.multUnidad[c]);
    f[`multK.${c}`] = String(P.multKg[c]);
  }
  return f;
}

const leer = (f: Record<string, string>) => (k: string) => (k in f ? f[k] : null);

describe("formulario de parametros", () => {
  it("ida y vuelta: el formulario con los valores actuales reproduce los parametros", () => {
    const r = parametrosDesdeFormulario(leer(formularioActual()), P);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.costoFijo).toBeCloseTo(P.costoFijo, 10);
    expect(r.datos.materialUsd["B/D"].recargo).toBeCloseTo(0.03, 10);
    expect(r.datos.recicladoVsBD["Rec Tuti"]).toBeCloseTo(-0.45, 10);
    expect(r.datos.multUnidad["30 dias"]).toBe(1.34);
    expect(r.datos.confeccionPor1000u).toEqual(P.confeccionPor1000u);
    expect(r.datos.polimeroCm2?.usd).toBe(0.055);
    expect(r.datos.polimeroCm2?.recargo).toBeCloseTo(0.32, 10);
  });

  it("acepta coma decimal y carga una confeccion nueva", () => {
    const f = formularioActual();
    f["conf.Bs Riñon"] = "12.500,5".replace(".", ""); // "12500,5"
    f["confNueva.nombre"] = "Fuelle especial";
    f["confNueva.valor"] = "9000";
    const r = parametrosDesdeFormulario(leer(f), P);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.datos.confeccionPor1000u["Bs Riñon"]).toBe(12500.5);
    expect(r.datos.confeccionPor1000u["Fuelle especial"]).toBe(9000);
  });

  it("quita una fila con la casilla 'quitar'", () => {
    const f = formularioActual();
    f["quitar.adic.Tubo"] = "on";
    const r = parametrosDesdeFormulario(leer(f), P);
    expect(r.ok && "Tubo" in r.datos.adicionalPesos).toBe(false);
  });

  it("exige motivo y numeros validos, y avisa por campo", () => {
    const f = formularioActual();
    f.motivo = "";
    f["mat.B/D.usd"] = "abc";
    f["multU.30 dias"] = "0";
    const r = parametrosDesdeFormulario(leer(f), P);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.errores.motivo).toBeDefined();
    expect(r.errores["mat.B/D.usd"]).toBeDefined();
    expect(r.errores["multU.30 dias"]).toBeDefined();
  });

  it("rechaza nombres repetidos en filas nuevas", () => {
    const f = formularioActual();
    f["adicNueva.nombre"] = "Lateral";
    f["adicNueva.valor"] = "100";
    const r = parametrosDesdeFormulario(leer(f), P);
    expect(r.ok).toBe(false);
  });

  it("ignora claves que no existian (no se inyectan tarifas)", () => {
    const f = formularioActual();
    f["mat.Titanio.usd"] = "999";
    f["mat.Titanio.rec"] = "0";
    const r = parametrosDesdeFormulario(leer(f), P);
    expect(r.ok && "Titanio" in r.datos.materialUsd).toBe(false);
  });
});
