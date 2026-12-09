import { inflateRawSync } from "node:zlib";

/**
 * Lector minimo de .xlsx (sin dependencias): un .xlsx es un zip con XML.
 * Lee la primera hoja y devuelve las celdas como texto, suficiente para las
 * exportaciones de iPN. Acepta etiquetas con prefijo de namespace (`<x:row>`,
 * como en el detalle de ventas). No soporta zip64 ni archivos cifrados.
 */

type Entrada = { nombre: string; datos: Buffer };

/** Entradas del zip, leyendo el directorio central (al final del archivo). */
function entradasZip(buf: Buffer): Entrada[] {
  let fin = -1;
  for (let i = buf.length - 22; i >= 0; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      fin = i;
      break;
    }
  }
  if (fin < 0) throw new Error("No es un archivo .xlsx (zip) válido.");
  const cantidad = buf.readUInt16LE(fin + 10);
  let pos = buf.readUInt32LE(fin + 16);
  const salida: Entrada[] = [];
  for (let n = 0; n < cantidad; n++) {
    if (buf.readUInt32LE(pos) !== 0x02014b50) throw new Error("Directorio del zip corrupto.");
    const metodo = buf.readUInt16LE(pos + 10);
    const tamComprimido = buf.readUInt32LE(pos + 20);
    const largoNombre = buf.readUInt16LE(pos + 28);
    const largoExtra = buf.readUInt16LE(pos + 30);
    const largoComentario = buf.readUInt16LE(pos + 32);
    const offsetLocal = buf.readUInt32LE(pos + 42);
    const nombre = buf.toString("utf8", pos + 46, pos + 46 + largoNombre);
    // Cabecera local: el nombre y el extra pueden tener otro largo que en el directorio.
    const largoNombreLocal = buf.readUInt16LE(offsetLocal + 26);
    const largoExtraLocal = buf.readUInt16LE(offsetLocal + 28);
    const inicio = offsetLocal + 30 + largoNombreLocal + largoExtraLocal;
    const crudo = buf.subarray(inicio, inicio + tamComprimido);
    const datos = metodo === 8 ? inflateRawSync(crudo) : metodo === 0 ? Buffer.from(crudo) : null;
    if (datos === null) throw new Error(`Método de compresión no soportado en ${nombre}.`);
    salida.push({ nombre, datos });
    pos += 46 + largoNombre + largoExtra + largoComentario;
  }
  return salida;
}

function desescapar(xml: string): string {
  return xml
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&amp;/g, "&");
}

/** Prefijo de namespace opcional en una etiqueta: `<row>` o `<x:row>`. */
const NS = String.raw`(?:[A-Za-z_][\w.-]*:)?`;
const RE_T = new RegExp(String.raw`<${NS}t(?:\s[^>]*)?>([\s\S]*?)<\/${NS}t>`, "g");
const RE_SI = new RegExp(String.raw`<${NS}si>([\s\S]*?)<\/${NS}si>`, "g");
const RE_ROW = new RegExp(String.raw`<${NS}row\b[^>]*>([\s\S]*?)<\/${NS}row>`, "g");
const RE_C = new RegExp(String.raw`<${NS}c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/${NS}c>)`, "g");
const RE_V = new RegExp(String.raw`<${NS}v>([\s\S]*?)<\/${NS}v>`);

/** Texto de un <si> o <is>: concatena los <t> (texto enriquecido tiene varios). */
function textoDe(xml: string): string {
  return [...xml.matchAll(RE_T)].map((m) => desescapar(m[1])).join("");
}

/** "AB" -> 27 (columna base 0 = 26). */
function indiceColumna(ref: string): number {
  const letras = /^[A-Z]+/.exec(ref)?.[0] ?? "A";
  let n = 0;
  for (const ch of letras) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Primera hoja del libro como matriz de textos (celdas vacias = ""). */
export function leerPrimeraHoja(archivo: Buffer): string[][] {
  const entradas = entradasZip(archivo);
  const buscar = (re: RegExp) => entradas.find((e) => re.test(e.nombre));
  const compartidas = buscar(/^xl\/sharedStrings\.xml$/);
  const cadenas = compartidas ? [...compartidas.datos.toString("utf8").matchAll(RE_SI)].map((m) => textoDe(m[1])) : [];
  const hoja = buscar(/^xl\/worksheets\/sheet1\.xml$/) ?? buscar(/^xl\/worksheets\/sheet\d+\.xml$/);
  if (!hoja) throw new Error("El .xlsx no tiene hojas.");
  const xml = hoja.datos.toString("utf8");

  const filas: string[][] = [];
  for (const fila of xml.matchAll(RE_ROW)) {
    const celdas: string[] = [];
    for (const celda of fila[1].matchAll(RE_C)) {
      const attrs = celda[1];
      const cuerpo = celda[2] ?? "";
      const ref = /\br="([A-Z]+)\d+"/.exec(attrs)?.[1] ?? "";
      const col = ref ? indiceColumna(ref) : celdas.length;
      const tipo = /\bt="(\w+)"/.exec(attrs)?.[1] ?? "n";
      let valor = "";
      if (tipo === "s") {
        const idx = Number(RE_V.exec(cuerpo)?.[1] ?? "-1");
        valor = cadenas[idx] ?? "";
      } else if (tipo === "inlineStr") {
        valor = textoDe(cuerpo);
      } else {
        valor = desescapar(RE_V.exec(cuerpo)?.[1] ?? "");
        if (tipo === "b") valor = valor === "1" ? "true" : "false";
      }
      while (celdas.length < col) celdas.push("");
      celdas[col] = valor;
    }
    filas.push(celdas);
  }
  return filas;
}
