import { readFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { crearDb } from "../src/db/client";
import { leerPrimeraHoja } from "../src/db/leer-xlsx";
import { articulos, categorias, clientes } from "../src/db/schema";
import { filaDeEncabezadosArticulos, filasDesdeTabla, mapearTablaIpn, parsearCsv } from "../src/lib/articulos-ipn";

/**
 * Importa el catalogo de articulos y categorias exportado desde iPN
 * ("Exportación a Excel" > "Exportar todos los artículos").
 *
 *   npx tsx --env-file-if-exists=.env.local scripts/importar-articulos-ipn.ts <archivo.xlsx|.csv>            (solo muestra el resumen)
 *   npx tsx --env-file-if-exists=.env.local scripts/importar-articulos-ipn.ts <archivo> --aplicar            (guarda)
 *   npx tsx --env-file-if-exists=.env.local --env-file-if-exists=.env.production.local scripts/importar-articulos-ipn.ts <archivo> --aplicar   (Neon)
 *
 * Idempotente: hace upsert por codigo, asi se puede volver a correr con una
 * exportacion nueva. Con PGlite no puede haber un `next dev` corriendo sobre
 * la misma carpeta.
 */

async function main() {
  const ruta = process.argv.find((a) => !a.startsWith("--") && /\.(xlsx|csv|txt)$/i.test(a));
  if (!ruta) throw new Error("Indicá el archivo exportado de iPN (.xlsx o .csv).");
  const aplicar = process.argv.includes("--aplicar");

  const archivo = readFileSync(resolve(ruta));
  const tabla = extname(ruta).toLowerCase() === ".xlsx" ? leerPrimeraHoja(archivo) : parsearCsv(archivo.toString("utf8"));
  const { articulos: lista, resumen, columnas } = mapearTablaIpn(filasDesdeTabla(tabla), filaDeEncabezadosArticulos(tabla) + 1);
  // iPN exporta una lista de precios por vez: lo que el archivo no trae no se pisa.
  const faltan = (["precioLista", "precioLista2", "precioProveedores", "idExterno"] as const).filter((c) => columnas[c] === undefined);

  console.log(`Filas leídas: ${resumen.leidas} · válidas: ${resumen.validas} · descartadas: ${resumen.descartadas.length}`);
  for (const d of resumen.descartadas.slice(0, 20)) console.log(`  fila ${d.fila}: ${d.motivo}`);
  if (resumen.descartadas.length > 20) console.log(`  … y ${resumen.descartadas.length - 20} más`);
  console.log(`Categorías (${resumen.categorias.length}): ${resumen.categorias.join(", ") || "—"}`);
  console.log(
    `Precio de lista: ${columnas.precioLista ?? "no viene"} · Ferva - Dema: ${columnas.precioLista2 ?? "no viene"} · Proveedores: ${columnas.precioProveedores ?? "no viene"}` +
      (faltan.length > 0 ? ` (no se modifican: ${faltan.join(", ")})` : ""),
  );
  if (resumen.sinCliente.length > 0) {
    console.log(`Códigos sin prefijo de cliente (${resumen.sinCliente.length}): ${resumen.sinCliente.slice(0, 10).join(", ")}${resumen.sinCliente.length > 10 ? "…" : ""}`);
  }
  if (lista.length === 0) throw new Error("No hay artículos válidos para importar. Revisá que la primera fila tenga los encabezados.");

  if (!aplicar) {
    console.log("\nNada guardado. Volvé a correr con --aplicar para importar.");
    process.exit(0);
  }

  const db = crearDb();
  // Numero de cliente de iPN -> id en clientes: por `codigo` (texto numerico) o por `id_externo`.
  const filasClientes = await db.select({ id: clientes.id, codigo: clientes.codigo, idExterno: clientes.idExterno }).from(clientes);
  const clientePorNumero = new Map<number, number>();
  for (const c of filasClientes) {
    if (c.idExterno !== null) clientePorNumero.set(c.idExterno, c.id);
    const n = c.codigo !== null && /^\d+$/.test(c.codigo.trim()) ? Number(c.codigo) : null;
    if (n !== null && !clientePorNumero.has(n)) clientePorNumero.set(n, c.id);
  }

  let nuevos = 0;
  let actualizados = 0;
  let sinCliente = 0;
  await db.transaction(async (tx) => {
    const categoriaPorNombre = new Map<string, number>();
    for (const nombre of resumen.categorias) {
      const [fila] = await tx
        .insert(categorias)
        .values({ nombre })
        .onConflictDoUpdate({ target: categorias.nombre, set: { activo: true } })
        .returning({ id: categorias.id });
      categoriaPorNombre.set(nombre, fila.id);
    }

    const existentes = new Set(
      (await tx.select({ codigo: articulos.codigo }).from(articulos).where(inArray(articulos.codigo, lista.map((a) => a.codigo)))).map((f) => f.codigo),
    );
    for (const a of lista) {
      const clienteId = a.numeroCliente !== null ? (clientePorNumero.get(a.numeroCliente) ?? null) : null;
      if (clienteId === null) sinCliente++;
      const fila = {
        descripcion: a.descripcion,
        categoriaId: a.categoria !== null ? (categoriaPorNombre.get(a.categoria) ?? null) : null,
        clienteId,
        marca: a.marca,
        ...(columnas.precioLista !== undefined && { precioLista: a.precioLista }),
        ...(columnas.precioLista2 !== undefined && { precioLista2: a.precioLista2 }),
        ...(columnas.precioProveedores !== undefined && { precioProveedores: a.precioProveedores }),
        ...(columnas.idExterno !== undefined && { idExterno: a.idExterno }),
        atributos: a.atributos,
        // Si iPN lo trae, ya esta dado de alta alla (aunque lo haya creado el sistema).
        pendienteIpn: false,
        activo: true,
        actualizadoEn: new Date(),
      };
      await tx
        .insert(articulos)
        .values({ codigo: a.codigo, ...fila })
        .onConflictDoUpdate({ target: articulos.codigo, set: fila });
      if (existentes.has(a.codigo)) actualizados++;
      else nuevos++;
    }
    await tx.execute(sql`select 1`);
  });

  const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(articulos).where(eq(articulos.activo, true));
  console.log(`\nListo: ${nuevos} artículos nuevos, ${actualizados} actualizados, ${sinCliente} sin cliente vinculado. Total activos: ${Number(total)}.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
