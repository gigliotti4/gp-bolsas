/**
 * Lectura del dolar oficial. Sin dependencias de Next ni de la base: solo
 * pide y parsea. Fuente principal: pagina del Banco de la Nacion Argentina
 * (cotizacion de billetes, "Dolar U.S.A"). Respaldo: dolarapi.com (oficial).
 */

export type CotizacionExterna = {
  compra: number | null;
  venta: number;
  fuente: "bna" | "dolarapi";
  fechaFuente: string | null;
};

const URL_BNA = "https://www.bna.com.ar/Personas";
const URL_RESPALDO = "https://dolarapi.com/v1/dolares/oficial";
const TIMEOUT_MS = 8000;

/** "1.645,50" o "1645,00" -> 1645.5 / 1645. */
export function parsearNumeroAr(texto: string): number | null {
  const limpio = texto.trim().replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(limpio)) return null;
  return Number(limpio);
}

/** Un valor razonable evita guardar basura si cambia el formato de la fuente. */
function plausible(venta: number, compra: number | null): boolean {
  if (!Number.isFinite(venta) || venta < 100 || venta > 100000) return false;
  if (compra !== null && (compra <= 0 || compra > venta)) return false;
  return true;
}

/** Extrae compra/venta del dolar billete de la pagina del BNA. */
export function parsearBna(html: string): CotizacionExterna | null {
  const ini = html.indexOf('id="billetes"');
  if (ini < 0) return null;
  const finRelativo = html.indexOf('id="divisas"', ini);
  const panel = html.slice(ini, finRelativo > ini ? finRelativo : ini + 3000);

  const fila = panel.match(
    /Dolar U\.S\.A<\/td>\s*<td>\s*([\d.,]+)\s*<\/td>\s*<td>\s*([\d.,]+)\s*<\/td>/i,
  );
  if (!fila) return null;
  const compra = parsearNumeroAr(fila[1]);
  const venta = parsearNumeroAr(fila[2]);
  if (venta === null || !plausible(venta, compra)) return null;

  const fecha = panel.match(/class="fechaCot">\s*([\d/]+)\s*</)?.[1] ?? null;
  const hora = html.match(/Hora Actualizaci[oó]n:\s*([\d:]+)/)?.[1] ?? null;
  return {
    compra,
    venta,
    fuente: "bna",
    fechaFuente: fecha ? (hora ? `${fecha} ${hora}` : fecha) : null,
  };
}

export function parsearRespaldo(json: unknown): CotizacionExterna | null {
  if (typeof json !== "object" || json === null) return null;
  const o = json as Record<string, unknown>;
  const venta = typeof o.venta === "number" ? o.venta : NaN;
  const compra = typeof o.compra === "number" ? o.compra : null;
  if (!plausible(venta, compra)) return null;
  return {
    compra,
    venta,
    fuente: "dolarapi",
    fechaFuente: typeof o.fechaActualizacion === "string" ? o.fechaActualizacion : null,
  };
}

async function pedir(url: string, cabeceras?: HeadersInit): Promise<Response> {
  return fetch(url, {
    headers: cabeceras,
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
}

/** Prueba el BNA y, si falla o cambio su formato, el respaldo. Null si ninguno responde. */
export async function traerCotizacion(): Promise<CotizacionExterna | null> {
  try {
    const r = await pedir(URL_BNA, { "User-Agent": "Mozilla/5.0 (cotizador GP Bolsas)" });
    if (r.ok) {
      const c = parsearBna(await r.text());
      if (c) return c;
    }
  } catch {
    // se intenta el respaldo
  }
  try {
    const r = await pedir(URL_RESPALDO);
    if (r.ok) return parsearRespaldo(await r.json());
  } catch {
    // sin cotizacion externa
  }
  return null;
}
