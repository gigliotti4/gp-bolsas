/**
 * Importacion del catalogo de articulos y categorias exportado desde iPN (el
 * sistema anterior). Modulo puro: parsea el CSV/XLSX ya leido como texto o
 * tabla, mapea las columnas por nombre (tolerante a tildes y variantes) y arma
 * las filas a guardar. El script `scripts/importar-articulos-ipn.ts` lo usa
 * contra la base; los tests lo usan con una muestra.
 *
 * En iPN el codigo del articulo es "NNN-NombreCliente-NN": numero de cliente,
 * nombre y numero de diseno. Coincide con `codigoInterno` de presupuestos y OT.
 */

export type CodigoArticulo = { numeroCliente: number; nombre: string; diseno: number | null };

/** "123-Farmacia Demo-02" -> { numeroCliente: 123, nombre: "Farmacia Demo", diseno: 2 }. */
export function parsearCodigoArticulo(codigo: string): CodigoArticulo | null {
  const s = codigo.trim();
  const conDiseno = /^(\d+)\s*-\s*(.+?)\s*-\s*(\d+)\s*$/.exec(s);
  if (conDiseno) return { numeroCliente: Number(conDiseno[1]), nombre: conDiseno[2], diseno: Number(conDiseno[3]) };
  const sinDiseno = /^(\d+)\s*-\s*(.+?)\s*$/.exec(s);
  if (sinDiseno) return { numeroCliente: Number(sinDiseno[1]), nombre: sinDiseno[2], diseno: null };
  return null;
}

/** Numero de cliente de iPN a partir de `clientes.codigo` ("634", "033"); null si no es numerico. */
export function numeroClienteIpn(codigoCliente: string | null | undefined): number | null {
  const t = codigoCliente?.trim() ?? "";
  return /^\d+$/.test(t) ? Number(t) : null;
}

/**
 * Apodo para un cliente sin articulos: la primera palabra con letras de su
 * nombre de fantasia o razon social, sin tildes ni simbolos ("Folex - Javier" -> "Folex").
 */
export function aliasDeCliente(c: { nombreFantasia?: string | null; razonSocial: string }): string {
  const fuente = c.nombreFantasia?.trim() || c.razonSocial;
  const palabras = fuente
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter((w) => /[A-Za-z]/.test(w));
  const w = palabras[0] ?? "Cliente";
  const corto = w.slice(0, 15);
  return corto[0].toUpperCase() + corto.slice(1);
}

/**
 * Numeros de cliente en uso: los de `clientes.codigo` y los que aparecen en codigos de diseno
 * ("632-Cimesmarilo-01"): el catalogo de iPN tiene articulos de clientes que no estan en el sistema.
 */
export function numerosDeClienteTomados(codigosCliente: readonly (string | null)[], codigosDiseno: readonly string[] = []): Set<number> {
  const tomados = new Set<number>();
  for (const c of codigosCliente) {
    const n = numeroClienteIpn(c);
    if (n !== null) tomados.add(n);
  }
  for (const c of codigosDiseno) {
    const p = parsearCodigoArticulo(c);
    if (p) tomados.add(p.numeroCliente);
  }
  return tomados;
}

/**
 * Numero para un cliente nuevo que todavia no tiene el de iPN: el siguiente al mayor de los numeros de
 * cliente comunes (1 a 999), salteando los que ya usa algun codigo de diseno (`codigosDiseno`). Los
 * especiales (1000 "Cliente particular", 1100) y los codigos largos de otro origen no cuentan para el
 * mayor, ni los numeros sueltos de los codigos (un "888-Nadalin-01" no hace saltar al 889).
 */
export function siguienteNumeroCliente(codigos: readonly (string | null)[], codigosDiseno: readonly string[] = []): number {
  let max = 0;
  for (const c of codigos) {
    const n = numeroClienteIpn(c);
    if (n !== null && n >= 1 && n <= 999 && n > max) max = n;
  }
  const tomados = numerosDeClienteTomados(codigos, codigosDiseno);
  let siguiente = max + 1;
  while (tomados.has(siguiente)) siguiente++;
  return siguiente;
}

/** Formato del numero de cliente en los codigos: 3 digitos ("82" -> "082"). */
export const numeroClienteTexto = (n: number) => String(n).padStart(3, "0");

/**
 * Codigo de articulo de cada renglon de una nota de venta. Los renglones que
 * salen de un item del presupuesto llevan articulo: si ya traen un codigo del
 * catalogo o uno con el numero de este cliente ("637-Brina-01"), se respeta
 * (es un diseno que se repite o el que se sugirio); si no, se genera el
 * siguiente diseno del cliente, contando los que ya se asignaron en la misma
 * nota (01, 02...). Los renglones sin item (polimero, sueltos) quedan como estan.
 */
export function codigosParaRenglones(
  ctx: { numeroCliente: number; alias: string; catalogo: ReadonlySet<string>; usados: readonly string[] },
  renglones: readonly { codigo: string; conArticulo: boolean }[],
): { codigo: string | null; nuevo: boolean }[] {
  const usados = [...ctx.usados];
  const asignados = new Set<string>();
  return renglones.map((r) => {
    const c = r.codigo.trim();
    if (!r.conArticulo) return { codigo: c === "" ? null : c, nuevo: false };
    const p = c === "" ? null : parsearCodigoArticulo(c);
    const propio = p !== null && p.numeroCliente === ctx.numeroCliente && p.diseno !== null;
    let codigo: string;
    if (c !== "" && (ctx.catalogo.has(c) || propio)) codigo = c;
    else codigo = sugerirCodigoArticulo(ctx.numeroCliente, ctx.alias, usados).codigo;
    usados.push(codigo);
    const nuevo = !ctx.catalogo.has(codigo) && !asignados.has(codigo);
    asignados.add(codigo);
    return { codigo, nuevo };
  });
}

export type SugerenciaCodigo = { codigo: string; alias: string; diseno: number; aliasExistente: boolean };

/**
 * Proximo codigo de articulo para un cliente, con el formato de iPN
 * "NNN-Apodo-NN": numero de cliente a 3 digitos, el apodo que ya usa en sus
 * codigos (el mas repetido; si no tiene, `aliasPorDefecto`) y el diseno
 * siguiente al mas alto entre `codigosExistentes` (catalogo de iPN, presupuestos
 * anteriores y los demas items del presupuesto que se esta armando).
 */
export function sugerirCodigoArticulo(numeroCliente: number, aliasPorDefecto: string, codigosExistentes: readonly string[]): SugerenciaCodigo {
  const usos = new Map<string, number>();
  let maxDiseno = 0;
  for (const c of codigosExistentes) {
    const p = parsearCodigoArticulo(c);
    if (!p || p.numeroCliente !== numeroCliente) continue;
    usos.set(p.nombre, (usos.get(p.nombre) ?? 0) + 1);
    if (p.diseno !== null) maxDiseno = Math.max(maxDiseno, p.diseno);
  }
  let alias = aliasPorDefecto;
  let mas = 0;
  for (const [nombre, n] of usos) {
    if (n > mas) {
      alias = nombre;
      mas = n;
    }
  }
  const diseno = maxDiseno + 1;
  return {
    codigo: `${String(numeroCliente).padStart(3, "0")}-${alias}-${String(diseno).padStart(2, "0")}`,
    alias,
    diseno,
    aliasExistente: usos.size > 0,
  };
}

/**
 * Codigo para un diseno nuevo del cliente en una OT cargada a mano: con su numero de iPN o, si todavia
 * no tiene, con `proximoNumero` (el que se le asigna al guardar, ver `numeroParaClienteNuevo`).
 */
export function codigoNuevoParaCliente(
  cliente: { codigo: string | null; razonSocial: string; nombreFantasia?: string | null },
  proximoNumero: number,
  usados: readonly string[],
): { codigo: string; numero: number; numeroNuevo: boolean } {
  const propio = numeroClienteIpn(cliente.codigo);
  const numero = propio ?? proximoNumero;
  return { codigo: sugerirCodigoArticulo(numero, aliasDeCliente(cliente), usados).codigo, numero, numeroNuevo: propio === null };
}

/**
 * Al guardar un codigo para un cliente que todavia no tiene numero de iPN: si es un codigo de diseno
 * ("645-Sol-01") con un numero libre, ese numero pasa a ser el del cliente. Si otro cliente lo tomo
 * mientras tanto, se reescribe con `siguiente` (el que toca ahora). Un codigo con otro formato, o con
 * un numero fuera de 1 a 999, queda como esta y el cliente sigue sin numero (null).
 */
export function numeroParaClienteNuevo(
  codigo: string,
  numerosTomados: ReadonlySet<number>,
  siguiente: number,
): { codigo: string; numero: number } | null {
  const p = parsearCodigoArticulo(codigo);
  if (!p || p.diseno === null || p.numeroCliente < 1 || p.numeroCliente > 999) return null;
  if (!numerosTomados.has(p.numeroCliente)) return { codigo: codigo.trim(), numero: p.numeroCliente };
  return { codigo: `${numeroClienteTexto(siguiente)}-${p.nombre}-${String(p.diseno).padStart(2, "0")}`, numero: siguiente };
}

/** "Descripción " -> "descripcion". */
export function normalizarEncabezado(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[.:]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Alias de cada columna, en orden de preferencia: si el archivo trae varias,
 * gana la primera de la lista (el export de iPN trae "Familia" y "Categoría";
 * la categoria es la segunda y la familia queda como atributo).
 */
export const COLUMNAS_IPN = {
  codigo: ["codigo", "cod", "cod articulo", "codigo articulo", "codigo de articulo", "sku"],
  descripcion: ["articulo / detalle", "descripcion", "nombre", "articulo", "detalle", "nombre articulo"],
  categoria: ["categoria", "rubro", "familia"],
  marca: ["marca"],
  precioLista: ["precio", "precio lista", "precio de lista", "clientes", "lista clientes", "precio clientes", "precio venta", "precio de venta"],
  precioLista2: ["ferva - dema", "ferva dema", "precio ferva - dema", "lista ferva - dema"],
  precioProveedores: ["proveedores", "lista proveedores", "precio proveedores"],
  idExterno: ["id", "id articulo", "id externo", "idarticulo"],
  stock: ["stock", "stock actual"],
} as const;
export type ColumnaIpn = keyof typeof COLUMNAS_IPN;

/** Para cada columna conocida, el encabezado original que la trae (o undefined). */
export function mapearEncabezados(encabezados: string[]): Partial<Record<ColumnaIpn, string>> {
  const salida: Partial<Record<ColumnaIpn, string>> = {};
  for (const [clave, alias] of Object.entries(COLUMNAS_IPN) as [ColumnaIpn, readonly string[]][]) {
    for (const a of alias) {
      const h = encabezados.find((e) => normalizarEncabezado(e) === a);
      if (h !== undefined) {
        salida[clave] = h;
        break;
      }
    }
  }
  return salida;
}

/** Numero de serie de fecha de Excel (dias desde 1899-12-30) -> "AAAA-MM-DD hh:mm"; otra cosa -> null. */
export function fechaSerialExcel(texto: string): string | null {
  if (!/^\d{4,6}(\.\d+)?$/.test(texto.trim())) return null;
  const ms = Math.round((Number(texto) - 25569) * 86_400_000);
  const iso = new Date(ms).toISOString();
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

export type ArticuloImportado = {
  codigo: string;
  descripcion: string;
  categoria: string | null;
  marca: string | null;
  precioLista: number | null;
  precioLista2: number | null;
  precioProveedores: number | null;
  idExterno: number | null;
  /** Numero de cliente del prefijo del codigo, para vincular con `clientes`. */
  numeroCliente: number | null;
  /** Columnas que no mapean a nada conocido (atributos de iPN), tal cual. */
  atributos: Record<string, string>;
};

/**
 * "1.234,56" -> 1234.56; "1234.56" -> 1234.56; vacio o no numerico -> null.
 * Con `puntoDecimal` el punto es siempre decimal ("1.250" -> 1.25): se usa
 * cuando la columna entera viene sin comas (el export .xlsx de iPN).
 */
export function numeroIpn(texto: string | undefined, puntoDecimal = false): number | null {
  let s = (texto ?? "").trim().replace(/\s|\$/g, "");
  if (s === "") return null;
  if (puntoDecimal) {
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  }
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** Categoria limpia: sin espacios dobles; vacia -> null. */
export function normalizarCategoria(texto: string | undefined): string | null {
  const s = (texto ?? "").replace(/\s+/g, " ").trim();
  return s === "" ? null : s;
}

export type FilaMapeada = { ok: true; articulo: ArticuloImportado } | { ok: false; motivo: string };

/** Una fila del export (encabezado original -> valor) a un articulo. */
export function mapearFilaIpn(
  fila: Record<string, string>,
  mapa = mapearEncabezados(Object.keys(fila)),
  preciosConPuntoDecimal = false,
): FilaMapeada {
  const valor = (c: ColumnaIpn) => (mapa[c] !== undefined ? (fila[mapa[c]] ?? "").trim() : "");
  if (mapa.codigo === undefined) return { ok: false, motivo: "No se encontró la columna de código." };
  const codigo = valor("codigo");
  if (codigo === "") return { ok: false, motivo: "Fila sin código." };
  const descripcion = valor("descripcion") || codigo;
  const usados = new Set(Object.values(mapa));
  const atributos: Record<string, string> = {};
  for (const [k, v] of Object.entries(fila)) {
    if (usados.has(k) || v.trim() === "") continue;
    // Las fechas del .xlsx vienen como numero de serie de Excel.
    atributos[k.trim()] = (/^fecha/.test(normalizarEncabezado(k)) && fechaSerialExcel(v)) || v.trim();
  }
  const idExterno = numeroIpn(valor("idExterno"));
  return {
    ok: true,
    articulo: {
      codigo,
      descripcion,
      categoria: normalizarCategoria(valor("categoria")),
      marca: valor("marca") || null,
      precioLista: numeroIpn(valor("precioLista"), preciosConPuntoDecimal),
      precioLista2: numeroIpn(valor("precioLista2"), preciosConPuntoDecimal),
      precioProveedores: numeroIpn(valor("precioProveedores"), preciosConPuntoDecimal),
      idExterno: idExterno !== null && Number.isInteger(idExterno) ? idExterno : null,
      numeroCliente: parsearCodigoArticulo(codigo)?.numeroCliente ?? null,
      atributos,
    },
  };
}

/**
 * CSV minimo: detecta el separador (";" o ",") en la primera linea, respeta
 * comillas dobles (con "" escapado) y saltos de linea \r\n. Suficiente para el
 * export de iPN sin sumar dependencias.
 */
export function parsearCsv(texto: string): string[][] {
  const limpio = texto.replace(/^﻿/, "");
  const primera = limpio.split(/\r?\n/, 1)[0] ?? "";
  const sep = (primera.match(/;/g)?.length ?? 0) >= (primera.match(/,/g)?.length ?? 0) ? ";" : ",";
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let enComillas = false;
  for (let i = 0; i < limpio.length; i++) {
    const ch = limpio[i];
    if (enComillas) {
      if (ch === '"') {
        if (limpio[i + 1] === '"') {
          campo += '"';
          i++;
        } else enComillas = false;
      } else campo += ch;
    } else if (ch === '"') enComillas = true;
    else if (ch === sep) {
      fila.push(campo);
      campo = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && limpio[i + 1] === "\n") i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = "";
    } else campo += ch;
  }
  if (campo !== "" || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas.filter((f) => f.some((c) => c.trim() !== ""));
}

/**
 * Indice de la fila de encabezados: la primera que tiene una columna de codigo
 * (el export .xlsx de iPN trae dos filas de titulo antes). Si no hay, la primera.
 */
export function filaDeEncabezadosArticulos(tabla: (string | number | null | undefined)[][]): number {
  const alias: readonly string[] = COLUMNAS_IPN.codigo;
  const i = tabla.findIndex((f) => f.some((c) => alias.includes(normalizarEncabezado(String(c ?? "")))));
  return i < 0 ? 0 : i;
}

/** Fila de encabezados (ver `filaDeEncabezadosArticulos`) y un objeto por cada fila de datos que le sigue. */
export function filasDesdeTabla(tabla: (string | number | null | undefined)[][]): Record<string, string>[] {
  const [enc, ...datos] = tabla.slice(filaDeEncabezadosArticulos(tabla));
  if (!enc) return [];
  const encabezados = enc.map((h) => String(h ?? "").trim());
  return datos.map((d) => {
    const fila: Record<string, string> = {};
    encabezados.forEach((h, i) => {
      if (h !== "") fila[h] = d[i] === null || d[i] === undefined ? "" : String(d[i]);
    });
    return fila;
  });
}

export type ResumenImportacion = {
  leidas: number;
  validas: number;
  descartadas: { fila: number; motivo: string }[];
  categorias: string[];
  sinCliente: string[];
};

/**
 * Mapea todas las filas y arma el resumen que muestra el script antes de aplicar.
 * `filaEncabezados` (1 = la primera) solo sirve para numerar las descartadas.
 * Devuelve tambien `columnas`: el script no pisa los datos de columnas que el
 * archivo no trae (iPN exporta una lista de precios por vez).
 */
export function mapearTablaIpn(
  filas: Record<string, string>[],
  filaEncabezados = 1,
): { articulos: ArticuloImportado[]; resumen: ResumenImportacion; columnas: Partial<Record<ColumnaIpn, string>> } {
  const mapa = mapearEncabezados(Object.keys(filas[0] ?? {}));
  // Si ningun precio trae coma, el punto es decimal (el .xlsx de iPN: "23.4135").
  const precios = [mapa.precioLista, mapa.precioLista2, mapa.precioProveedores].filter((c): c is string => c !== undefined);
  const puntoDecimal = precios.length > 0 && filas.every((f) => precios.every((c) => !(f[c] ?? "").includes(",")));
  const articulos: ArticuloImportado[] = [];
  const descartadas: ResumenImportacion["descartadas"] = [];
  const vistos = new Set<string>();
  filas.forEach((f, i) => {
    const r = mapearFilaIpn(f, mapa, puntoDecimal);
    if (!r.ok) {
      descartadas.push({ fila: i + filaEncabezados + 1, motivo: r.motivo });
      return;
    }
    if (vistos.has(r.articulo.codigo)) {
      descartadas.push({ fila: i + filaEncabezados + 1, motivo: `Código repetido: ${r.articulo.codigo}` });
      return;
    }
    vistos.add(r.articulo.codigo);
    articulos.push(r.articulo);
  });
  const categorias = [...new Set(articulos.map((a) => a.categoria).filter((c): c is string => c !== null))].sort();
  const sinCliente = articulos.filter((a) => a.numeroCliente === null).map((a) => a.codigo);
  return { articulos, resumen: { leidas: filas.length, validas: articulos.length, descartadas, categorias, sinCliente }, columnas: mapa };
}
