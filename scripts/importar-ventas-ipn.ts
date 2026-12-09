import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { and, eq, notInArray, sql } from "drizzle-orm";
import { crearDb } from "../src/db/client";
import { leerPrimeraHoja } from "../src/db/leer-xlsx";
import { articulos, clientes, ventasIpn, ventasIpnItems } from "../src/db/schema";
import { interpretarVentasIpn } from "../src/lib/ventas-ipn";

/**
 * Importa el historial de ventas de iPN: Reportes > Ventas > "Detalle de ventas
 * realizadas", "Exportar Excel" con "Encabezados - Detalles - Valores" (iPN
 * exporta de a un mes como maximo: se corre una vez por archivo).
 *
 *   npx tsx --env-file-if-exists=.env.local scripts/importar-ventas-ipn.ts <archivo.xlsx>             (solo muestra el resumen)
 *   npx tsx --env-file-if-exists=.env.local scripts/importar-ventas-ipn.ts <archivo.xlsx> --aplicar   (guarda)
 *   npx tsx --env-file-if-exists=.env.local --env-file-if-exists=.env.production.local scripts/importar-ventas-ipn.ts <archivo.xlsx> --aplicar   (Neon)
 *
 * Idempotente: upsert por "ID operación" (comprobante) e "ID de fila" (renglon),
 * asi un mes se puede volver a importar. El cliente se vincula por el ID de
 * iPN (`clientes.id_externo`) o, si no esta, por CUIT; el articulo, por codigo.
 * Con PGlite no puede haber un `next dev` corriendo sobre la misma carpeta.
 */

const pesos = (n: number) => n.toLocaleString("es-AR", { style: "currency", currency: "ARS" });

async function main() {
  const ruta = process.argv.find((a) => !a.startsWith("--") && /\.xlsx$/i.test(a));
  if (!ruta) throw new Error("Indicá el archivo .xlsx exportado de iPN (Detalle de ventas realizadas).");
  const aplicar = process.argv.includes("--aplicar");

  const { ventas, resumen } = interpretarVentasIpn(leerPrimeraHoja(readFileSync(resolve(ruta))));

  console.log(`Período: ${resumen.desde ?? "—"} a ${resumen.hasta ?? "—"}`);
  console.log(`Filas: ${resumen.filas} · comprobantes: ${resumen.comprobantes} · renglones: ${resumen.renglones} · descartadas: ${resumen.descartadas.length}`);
  console.log(`Por tipo: ${Object.entries(resumen.porTipo).map(([t, n]) => `${t} ${n}`).join(", ") || "—"}`);
  console.log(`Neto cuenta A: ${pesos(resumen.netoPorCuenta.A)} · cuenta B: ${pesos(resumen.netoPorCuenta.B)} (comparar con el reporte de iPN filtrado por cuenta)`);
  for (const [ref, n] of Object.entries(resumen.ignoradas)) console.log(`Filas "${ref}" ignoradas: ${n}`);
  for (const d of resumen.descartadas.slice(0, 20)) console.log(`  descartada fila ${d.fila}: ${d.motivo}`);
  if (resumen.descartadas.length > 20) console.log(`  … y ${resumen.descartadas.length - 20} más`);
  for (const a of resumen.advertencias.slice(0, 20)) console.log(`  aviso fila ${a.fila}: ${a.motivo}`);
  if (resumen.advertencias.length > 20) console.log(`  … y ${resumen.advertencias.length - 20} avisos más`);
  if (ventas.length === 0) throw new Error("No hay comprobantes válidos para importar.");

  if (!aplicar) {
    console.log("\nNada guardado. Volvé a correr con --aplicar para importar.");
    process.exit(0);
  }

  const db = crearDb();
  const filasClientes = await db.select({ id: clientes.id, idExterno: clientes.idExterno, cuit: clientes.cuit }).from(clientes);
  const clientePorIdIpn = new Map<number, number>();
  const clientePorCuit = new Map<string, number>();
  for (const c of filasClientes) {
    if (c.idExterno !== null) clientePorIdIpn.set(c.idExterno, c.id);
    const cuit = c.cuit?.replace(/\D/g, "");
    if (cuit && !clientePorCuit.has(cuit)) clientePorCuit.set(cuit, c.id);
  }
  const articuloPorCodigo = new Map(
    (await db.select({ id: articulos.id, codigo: articulos.codigo }).from(articulos)).map((a) => [a.codigo.trim().toLowerCase(), a.id]),
  );

  const existentes = new Set((await db.select({ idOperacion: ventasIpn.idOperacion }).from(ventasIpn)).map((f) => f.idOperacion));
  let nuevos = 0;
  let actualizados = 0;
  let sinCliente = 0;
  let renglonesSinArticulo = 0;
  await db.transaction(async (tx) => {
    for (const v of ventas) {
      const clienteId =
        (v.clienteIdIpn !== null ? clientePorIdIpn.get(v.clienteIdIpn) : undefined) ??
        (v.documento !== null && v.documento.length === 11 ? clientePorCuit.get(v.documento) : undefined) ??
        null;
      if (clienteId === null) sinCliente++;
      const { items, ...cabecera } = v;
      const fila = { ...cabecera, clienteId, importadoEn: new Date() };
      const [{ id: ventaId }] = await tx
        .insert(ventasIpn)
        .values(fila)
        .onConflictDoUpdate({ target: ventasIpn.idOperacion, set: fila })
        .returning({ id: ventasIpn.id });
      if (existentes.has(v.idOperacion)) actualizados++;
      else nuevos++;

      for (const it of items) {
        const articuloId = it.codigo !== null ? (articuloPorCodigo.get(it.codigo.trim().toLowerCase()) ?? null) : null;
        if (articuloId === null) renglonesSinArticulo++;
        const renglon = { ...it, ventaId, articuloId };
        await tx.insert(ventasIpnItems).values(renglon).onConflictDoUpdate({ target: ventasIpnItems.idFila, set: renglon });
      }
      // Renglones que ya no estan en iPN para este comprobante.
      const filas = items.map((it) => it.idFila);
      await tx
        .delete(ventasIpnItems)
        .where(filas.length > 0 ? and(eq(ventasIpnItems.ventaId, ventaId), notInArray(ventasIpnItems.idFila, filas)) : eq(ventasIpnItems.ventaId, ventaId));
    }
  });

  const [{ total }] = await db.select({ total: sql<number>`count(*)` }).from(ventasIpn);
  console.log(
    `\nListo: ${nuevos} comprobantes nuevos, ${actualizados} actualizados, ${sinCliente} sin cliente vinculado, ` +
      `${renglonesSinArticulo} renglones sin artículo vinculado. Total en el historial: ${Number(total)}.`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
