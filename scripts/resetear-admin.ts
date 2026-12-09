import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { crearDb } from "../src/db/client";
import { usuarios } from "../src/db/schema";

/**
 * Pone al usuario admin (SEED_ADMIN_EMAIL) la contrasena SEED_ADMIN_PASSWORD y lo
 * deja activo. Para cuando se pierde la clave de una base local o de prueba.
 *
 *   PGLITE_DIR=./.data/pglite-mvp npx tsx --env-file-if-exists=.env.local scripts/resetear-admin.ts
 *
 * PGlite admite un solo proceso: detener el next dev/start que use esa carpeta antes.
 * No imprime la contrasena.
 */
async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) throw new Error("Faltan SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD en el entorno.");
  const db = crearDb();
  const [u] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email)).limit(1);
  if (!u) {
    await db.insert(usuarios).values({ nombre: "Administrador", email, passwordHash: await bcrypt.hash(password, 12), rol: "admin" });
    console.log(`Admin ${email} creado con la contraseña de SEED_ADMIN_PASSWORD.`);
  } else {
    await db.update(usuarios).set({ passwordHash: await bcrypt.hash(password, 12), activo: true }).where(eq(usuarios.id, u.id));
    console.log(`Admin ${email}: contraseña igualada a SEED_ADMIN_PASSWORD y usuario activo.`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
