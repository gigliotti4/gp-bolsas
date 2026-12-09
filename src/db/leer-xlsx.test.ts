import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { leerPrimeraHoja } from "./leer-xlsx";

/** CRC-32 estandar, para armar el zip de prueba. */
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

/** Zip minimo (deflate) con las entradas dadas. */
function zip(entradas: Record<string, string>): Buffer {
  const locales: Buffer[] = [];
  const centrales: Buffer[] = [];
  let offset = 0;
  for (const [nombre, texto] of Object.entries(entradas)) {
    const datos = Buffer.from(texto, "utf8");
    const comprimido = deflateRawSync(datos);
    const n = Buffer.from(nombre, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc32(datos), 14);
    local.writeUInt32LE(comprimido.length, 18);
    local.writeUInt32LE(datos.length, 22);
    local.writeUInt16LE(n.length, 26);
    locales.push(local, n, comprimido);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(crc32(datos), 16);
    central.writeUInt32LE(comprimido.length, 20);
    central.writeUInt32LE(datos.length, 24);
    central.writeUInt16LE(n.length, 28);
    central.writeUInt32LE(offset, 42);
    centrales.push(central, n);
    offset += local.length + n.length + comprimido.length;
  }
  const cuerpoCentral = Buffer.concat(centrales);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0);
  fin.writeUInt16LE(centrales.length / 2, 8);
  fin.writeUInt16LE(centrales.length / 2, 10);
  fin.writeUInt32LE(cuerpoCentral.length, 12);
  fin.writeUInt32LE(offset, 16);
  return Buffer.concat([...locales, cuerpoCentral, fin]);
}

const SHARED = `<?xml version="1.0"?><sst count="3" uniqueCount="3"><si><t>Código</t></si><si><t>Descripción</t></si><si><r><t>Bolsa </t></r><r><t>30x40 &amp; fondo</t></r></si></sst>`;
const SHEET = `<?xml version="1.0"?><worksheet><sheetData>
<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="inlineStr"><is><t>Precio</t></is></c></row>
<row r="2"><c r="A2" t="inlineStr"><is><t>123-Demo-01</t></is></c><c r="B2" t="s"><v>2</v></c><c r="C2"><v>1250.5</v></c></row>
<row r="3"><c r="A3" t="inlineStr"><is><t>45-Otro</t></is></c><c r="C3"><v>800</v></c></row>
</sheetData></worksheet>`;

describe("leerPrimeraHoja", () => {
  it("lee cadenas compartidas, inline y numeros, respetando columnas salteadas", () => {
    const archivo = zip({ "xl/sharedStrings.xml": SHARED, "xl/worksheets/sheet1.xml": SHEET, "[Content_Types].xml": "<Types/>" });
    expect(leerPrimeraHoja(archivo)).toEqual([
      ["Código", "Descripción", "Precio"],
      ["123-Demo-01", "Bolsa 30x40 & fondo", "1250.5"],
      ["45-Otro", "", "800"],
    ]);
  });

  it("lee hojas con prefijo de namespace (export de ventas de iPN)", () => {
    const hoja = `﻿<?xml version="1.0"?><x:worksheet xmlns:x="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><x:sheetData>
<x:row r="1"><x:c r="A1" t="inlineStr"><x:is><x:t xml:space="preserve">Referencia</x:t></x:is></x:c><x:c r="B1" s="2" /><x:c r="C1" t="inlineStr"><x:is><x:t>Total</x:t></x:is></x:c></x:row>
<x:row r="2"><x:c r="A2" t="inlineStr"><x:is><x:t xml:space="preserve">Encabezado</x:t></x:is></x:c><x:c r="C2"><x:v>538106.36</x:v></x:c></x:row>
</x:sheetData></x:worksheet>`;
    const archivo = zip({ "xl/worksheets/sheet1.xml": hoja });
    expect(leerPrimeraHoja(archivo)).toEqual([
      ["Referencia", "", "Total"],
      ["Encabezado", "", "538106.36"],
    ]);
  });

  it("rechaza lo que no es un zip", () => {
    expect(() => leerPrimeraHoja(Buffer.from("hola"))).toThrow(/xlsx/);
  });
});
