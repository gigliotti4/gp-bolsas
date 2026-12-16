/**
 * Validacion de CUIT/CUIL argentino (11 digitos con digito verificador, modulo 11).
 * Necesaria para facturar en ARCA: un CUIT mal cargado rechaza la factura.
 */

/** Tipos de documento del cliente (el CUIT/CUIL tambien sirve de documento). */
export const TIPOS_DOCUMENTO = ["CUIT", "CUIL", "DNI"] as const;

const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

/** Deja solo los digitos ("30-12345678-1" -> "30123456781"). */
export function normalizarCuit(entrada: string): string {
  return entrada.replace(/\D/g, "");
}

export function validarCuit(entrada: string): boolean {
  const cuit = normalizarCuit(entrada);
  if (!/^\d{11}$/.test(cuit)) return false;
  const suma = PESOS.reduce((acc, peso, i) => acc + peso * Number(cuit[i]), 0);
  let dv = 11 - (suma % 11);
  if (dv === 11) dv = 0;
  if (dv === 10) return false; // no se emiten CUIT con este resultado
  return dv === Number(cuit[10]);
}

/** "30123456781" -> "30-12345678-1". Si no tiene 11 digitos, lo devuelve como esta. */
export function formatearCuit(cuit: string): string {
  const d = normalizarCuit(cuit);
  return d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : cuit;
}
