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

export const COLUMNAS_IPN = {
  codigo: ["codigo", "cod", "cod articulo", "codigo articulo", "codigo de articulo", "sku"],
  descripcion: ["descripcion", "nombre", "articulo", "detalle", "nombre articulo"],
  categoria: ["categoria", "rubro", "familia"],
  marca: ["marca"],
  precioLista: ["precio", "precio lista", "precio de lista", "clientes", "lista clientes", "precio clientes", "precio venta", "precio de venta"],
  precioLista2: ["ferva - dema", "ferva dema", "precio ferva - dema", "lista ferva - dema"],
  idExterno: ["id", "id articulo", "id externo", "idarticulo"],
  stock: ["stock", "stock actual"],
} as const;
export type ColumnaIpn = keyof typeof COLUMNAS_IPN;

/** Para cada columna conocida, el encabezado original que la trae (o undefined). */
export function mapearEncabezados(encabezados: string[]): Partial<Record<ColumnaIpn, string>> {
  const salida: Partial<Record<ColumnaIpn, string>> = {};
  for (const [clave, alias] of Object.entries(COLUMNAS_IPN) as [ColumnaIpn, readonly string[]][]) {
    const h = encabezados.find((e) => alias.includes(normalizarEncabezado(e)));
    if (h !== undefined) salida[clave] = h;
  }
  return salida;
}

export type ArticuloImportado = {
  codigo: string;
  descripcion: string;
  categoria: string | null;
  marca: string | null;
  precioLista: number | null;
  precioLista2: number | null;
  idExterno: number | null;
  /** Numero de cliente del prefijo del codigo, para vincular con `clientes`. */
  numeroCliente: number | null;
  /** Columnas que no mapean a nada conocido (atributos de iPN), tal cual. */
  atributos: Record<string, string>;
};

/** "1.234,56" -> 1234.56; "1234.56" -> 1234.56; vacio o no numerico -> null. */
export function numeroIpn(texto: string | undefined): number | null {
  let s = (texto ?? "").trim().replace(/\s|\$/g, "");
  if (s === "") return null;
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
export function mapearFilaIpn(fila: Record<string, string>, mapa = mapearEncabezados(Object.keys(fila))): FilaMapeada {
  const valor = (c: ColumnaIpn) => (mapa[c] !== undefined ? (fila[mapa[c]] ?? "").trim() : "");
  if (mapa.codigo === undefined) return { ok: false, motivo: "No se encontró la columna de código." };
  const codigo = valor("codigo");
  if (codigo === "") return { ok: false, motivo: "Fila sin código." };
  const descripcion = valor("descripcion") || codigo;
  const usados = new Set(Object.values(mapa));
  const atributos: Record<string, string> = {};
  for (const [k, v] of Object.entries(fila)) {
    if (!usados.has(k) && v.trim() !== "") atributos[k.trim()] = v.trim();
  }
  const idExterno = numeroIpn(valor("idExterno"));
  return {
    ok: true,
    articulo: {
      codigo,
      descripcion,
      categoria: normalizarCategoria(valor("categoria")),
      marca: valor("marca") || null,
      precioLista: numeroIpn(valor("precioLista")),
      precioLista2: numeroIpn(valor("precioLista2")),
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

/** Primera fila como encabezados; devuelve un objeto por fila de datos. */
export function filasDesdeTabla(tabla: (string | number | null | undefined)[][]): Record<string, string>[] {
  const [enc, ...datos] = tabla;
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

/** Mapea todas las filas y arma el resumen que muestra el script antes de aplicar. */
export function mapearTablaIpn(filas: Record<string, string>[]): { articulos: ArticuloImportado[]; resumen: ResumenImportacion } {
  const mapa = mapearEncabezados(Object.keys(filas[0] ?? {}));
  const articulos: ArticuloImportado[] = [];
  const descartadas: ResumenImportacion["descartadas"] = [];
  const vistos = new Set<string>();
  filas.forEach((f, i) => {
    const r = mapearFilaIpn(f, mapa);
    if (!r.ok) {
      descartadas.push({ fila: i + 2, motivo: r.motivo });
      return;
    }
    if (vistos.has(r.articulo.codigo)) {
      descartadas.push({ fila: i + 2, motivo: `Código repetido: ${r.articulo.codigo}` });
      return;
    }
    vistos.add(r.articulo.codigo);
    articulos.push(r.articulo);
  });
  const categorias = [...new Set(articulos.map((a) => a.categoria).filter((c): c is string => c !== null))].sort();
  const sinCliente = articulos.filter((a) => a.numeroCliente === null).map((a) => a.codigo);
  return { articulos, resumen: { leidas: filas.length, validas: articulos.length, descartadas, categorias, sinCliente } };
}
