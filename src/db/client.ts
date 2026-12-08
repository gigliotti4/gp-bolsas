import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { drizzle as drizzlePg } from "drizzle-orm/node-postgres";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";

/** Tipo comun a los dos drivers: el codigo de la app no depende de cual se use. */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/**
 * Crea la conexion a la base.
 *  - Con DATABASE_URL: Postgres real (produccion).
 *  - Sin DATABASE_URL: PGlite (Postgres embebido) en ./.data/pglite, para
 *    desarrollar sin instalar nada.
 * No importa "server-only" para poder usarse desde scripts (migrar, seed).
 */
export function crearDb(): Db {
  const url = process.env.DATABASE_URL;
  if (url) return drizzlePg(new Pool({ connectionString: url }), { schema });
  const dir = process.env.PGLITE_DIR ?? "./.data/pglite";
  mkdirSync(dirname(dir), { recursive: true });
  return drizzlePglite(new PGlite(dir), { schema });
}
