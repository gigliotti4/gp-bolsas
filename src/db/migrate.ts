import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate as migratePg } from "drizzle-orm/node-postgres/migrator";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { crearDb } from "./client";
import type * as schema from "./schema";

async function main() {
  // Las migraciones van por la conexion directa (sin pooler), como recomienda Neon.
  if (process.env.DATABASE_URL_UNPOOLED) process.env.DATABASE_URL = process.env.DATABASE_URL_UNPOOLED;
  const db = crearDb();
  const opciones = { migrationsFolder: "./drizzle" };
  if (process.env.DATABASE_URL) {
    await migratePg(db as unknown as NodePgDatabase<typeof schema>, opciones);
  } else {
    await migratePglite(db as unknown as PgliteDatabase<typeof schema>, opciones);
  }
  console.log("Migraciones aplicadas.");
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
