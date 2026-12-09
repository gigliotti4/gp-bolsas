import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { PARAMETROS_USD_DEFECTO } from "@/lib/pricing/tarifas";
import { crearDb } from "./client";
import { parametrosCosto, usuarios } from "./schema";
import { ETIQUETA_SECTOR, SECTORES } from "@/lib/ot/opciones";

/**
 * Datos iniciales (idempotente):
 *  - Usuario administrador (el duenio). Requiere SEED_ADMIN_EMAIL y
 *    SEED_ADMIN_PASSWORD en el entorno (ver .env.example).
 *  - Primera version de parametros de costo, copiada del Excel.
 *  - Si hay SEED_OPERARIO_PASSWORD: un usuario operario por sector
 *    (extrusion@, impresion@, confeccion@ con el dominio del admin).
 */
async function main() {
  const email = process.env.SEED_ADMIN_EMAIL;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) {
    throw new Error("Faltan SEED_ADMIN_EMAIL y SEED_ADMIN_PASSWORD (ver .env.example).");
  }
  const db = crearDb();

  const existente = await db.select().from(usuarios).where(eq(usuarios.email, email));
  let adminId = existente[0]?.id;
  if (!adminId) {
    const [nuevo] = await db
      .insert(usuarios)
      .values({
        nombre: "Administrador",
        email,
        passwordHash: await bcrypt.hash(password, 12),
        rol: "admin",
      })
      .returning({ id: usuarios.id });
    adminId = nuevo.id;
    console.log("Usuario administrador creado.");
  } else {
    console.log("El usuario administrador ya existe.");
  }

  const params = await db.select({ id: parametrosCosto.id }).from(parametrosCosto).limit(1);
  if (params.length === 0) {
    await db.insert(parametrosCosto).values({
      dolar: 1645,
      datos: PARAMETROS_USD_DEFECTO,
      motivo: "Carga inicial desde el Excel (12-Diciembre-2026)",
      creadoPor: adminId,
    });
    console.log("Parametros de costo iniciales cargados.");
  } else {
    console.log("Ya hay parametros de costo.");
  }
  const passOperario = process.env.SEED_OPERARIO_PASSWORD;
  if (passOperario) {
    const dominio = email.split("@")[1];
    const hash = await bcrypt.hash(passOperario, 12);
    for (const sector of SECTORES) {
      const emailOp = `${sector}@${dominio}`;
      const [ya] = await db.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, emailOp));
      if (ya) continue;
      await db.insert(usuarios).values({ nombre: `Tablet ${ETIQUETA_SECTOR[sector]}`, email: emailOp, passwordHash: hash, rol: "operario", sector });
      console.log(`Operario ${emailOp} creado.`);
    }
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
