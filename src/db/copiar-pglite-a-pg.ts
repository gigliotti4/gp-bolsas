import { sql, getTableName, type SQLWrapper } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";

/**
 * Copia todos los datos de la base PGlite (./.data/pglite o PGLITE_DIR) al
 * Postgres de DATABASE_URL_UNPOOLED (o DATABASE_URL). Se usa una sola vez, al pasar produccion a
 * Postgres real. Antes hay que correr `npm run db:migrate:prod` para crear
 * las tablas en el destino.
 *
 * Las tablas destino tienen que estar vacias; con --forzar se vacian primero.
 * Los ids se copian tal cual (para conservar las FKs) y al final se ajustan
 * las secuencias.
 */

/** Orden de copia: cada tabla despues de las que referencia (usuarios -> vendedores, etc.). */
const TABLAS: PgTable[] = [
  schema.vendedores,
  schema.usuarios,
  schema.comisionesCanal,
  schema.clientes,
  schema.parametrosCosto,
  schema.cotizacionesDolar,
  schema.presupuestos,
  schema.presupuestoItems,
  schema.ordenesTrabajo,
  schema.presupuestoEventos,
  schema.otEtapas,
  schema.comprobantes,
  schema.remitos,
  schema.categorias,
  schema.articulos,
  schema.otImagenes,
];

/** Tablas sin columna `id` serial (no hay secuencia que ajustar). */
const SIN_SERIAL = new Set<string>([getTableName(schema.comisionesCanal)]);

const LOTE = 500;
/** Las imagenes van en base64 (hasta 4 MB cada una): lotes chicos para no pasar el tamaño maximo del mensaje. */
const LOTE_IMAGENES = 10;

async function main() {
  // Carga masiva: mejor por la conexion directa (sin pooler) si existe.
  const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL (el Postgres destino).");
  const forzar = process.argv.includes("--forzar");

  const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
  const pglite = new PGlite(dir);
  const origen = drizzlePglite(pglite, { schema });
  const pool = new Pool({ connectionString: url });
  const destino = drizzlePg(pool, { schema });

  // Las tablas destino deben estar vacias.
  for (const t of TABLAS) {
    const n = await contar(destino, t);
    if (n > 0 && !forzar) {
      throw new Error(
        `La tabla ${getTableName(t)} ya tiene ${n} filas en el destino. ` +
          `Usa --forzar para vaciarla antes de copiar.`,
      );
    }
  }

  await destino.transaction(async (tx) => {
    if (forzar) {
      const nombres = TABLAS.map((t) => `"${getTableName(t)}"`).join(", ");
      await tx.execute(sql.raw(`TRUNCATE ${nombres} RESTART IDENTITY CASCADE`));
    }

    for (const t of TABLAS) {
      const filas = await origen.select().from(t as never);
      const lote = t === schema.otImagenes ? LOTE_IMAGENES : LOTE;
      for (let i = 0; i < filas.length; i += lote) {
        await tx.insert(t).values(filas.slice(i, i + lote) as never);
      }
      const nombre = getTableName(t);
      if (SIN_SERIAL.has(nombre)) {
        console.log(`${nombre}: ${filas.length} filas copiadas`);
        continue;
      }
      // La secuencia sigue despues del mayor id copiado.
      await tx.execute(
        sql.raw(
          `SELECT setval(pg_get_serial_sequence('"${nombre}"', 'id'), ` +
            `COALESCE((SELECT MAX(id) FROM "${nombre}"), 1), ` +
            `(SELECT MAX(id) FROM "${nombre}") IS NOT NULL)`,
        ),
      );
      console.log(`${nombre}: ${filas.length} filas copiadas`);
    }
  });

  // Verificacion: mismos conteos en los dos lados.
  let ok = true;
  for (const t of TABLAS) {
    const a = await contar(origen, t);
    const b = await contar(destino, t);
    const marca = a === b ? "ok" : "DIFIERE";
    if (a !== b) ok = false;
    console.log(`${getTableName(t).padEnd(20)} origen=${a} destino=${b} ${marca}`);
  }

  await pool.end();
  await pglite.close();
  if (!ok) throw new Error("Los conteos no coinciden. Revisar antes de usar la base.");
  console.log("Copia completa.");
  process.exit(0);
}

type ConExecute = { execute: (q: SQLWrapper) => Promise<unknown> };

async function contar(db: ConExecute, t: PgTable) {
  const r = (await db.execute(sql.raw(`SELECT count(*)::int AS n FROM "${getTableName(t)}"`))) as
    | { rows?: { n: number }[] }
    | { n: number }[];
  const filas = Array.isArray(r) ? r : (r.rows ?? []);
  return Number(filas[0]?.n ?? 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
