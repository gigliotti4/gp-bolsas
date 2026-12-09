import bcrypt from "bcryptjs";
import { appendFileSync, mkdirSync } from "node:fs";
import { eq, isNull } from "drizzle-orm";
import { crearDb } from "../src/db/client";
import { usuarios, vendedores } from "../src/db/schema";
import { contrasenaProvisoria, emailDisponible } from "../src/lib/usuarios-vendedores";

/**
 * Crea un usuario con rol vendedor para cada vendedor activo que todavia no tenga
 * cuenta (usuarios.vendedor_id). Email provisorio nombre.apellido@<dominio de
 * SEED_ADMIN_EMAIL> y contrasena aleatoria. Idempotente: una segunda corrida no crea nada.
 *
 *   npx tsx --env-file-if-exists=.env.local scripts/crear-usuarios-vendedores.ts            # muestra que haria
 *   npx tsx --env-file-if-exists=.env.local scripts/crear-usuarios-vendedores.ts --aplicar  # crea
 *
 * Las contrasenas se escriben una sola vez en .data/usuarios-vendedores.txt (carpeta
 * ignorada por git); con --sin-archivo se imprimen en consola en lugar de guardarse.
 * PGlite admite un solo proceso: detener el next dev/start que use esa carpeta antes.
 */
async function main() {
  const aplicar = process.argv.includes("--aplicar");
  const sinArchivo = process.argv.includes("--sin-archivo");
  const dominio = process.env.SEED_ADMIN_EMAIL?.split("@")[1] || "gpbolsas.local";
  const db = crearDb();

  const pendientes = await db
    .select({ id: vendedores.id, nombre: vendedores.nombre })
    .from(vendedores)
    .leftJoin(usuarios, eq(usuarios.vendedorId, vendedores.id))
    .where(isNull(usuarios.id));
  const activos = await db.select({ id: vendedores.id, activo: vendedores.activo }).from(vendedores);
  const inactivo = new Set(activos.filter((v) => !v.activo).map((v) => v.id));
  const aCrear = pendientes.filter((v) => !inactivo.has(v.id));

  if (aCrear.length === 0) {
    console.log("Todos los vendedores activos ya tienen usuario. Nada que hacer.");
    process.exit(0);
  }

  const ocupados = new Set((await db.select({ email: usuarios.email }).from(usuarios)).map((u) => u.email));
  const lineas: string[] = [];
  for (const v of aCrear) {
    const email = emailDisponible(v.nombre, dominio, ocupados);
    ocupados.add(email);
    if (!aplicar) {
      console.log(`Crearía: ${v.nombre} <${email}> (rol vendedor, vinculado al vendedor #${v.id})`);
      continue;
    }
    const pass = contrasenaProvisoria();
    await db.insert(usuarios).values({
      nombre: v.nombre,
      email,
      rol: "vendedor",
      vendedorId: v.id,
      passwordHash: await bcrypt.hash(pass, 12),
    });
    lineas.push(`${v.nombre}\t${email}\t${pass}`);
    console.log(`Creado: ${v.nombre} <${email}>`);
  }

  if (!aplicar) {
    console.log(`\n${aCrear.length} usuario(s) por crear. Volvé a correr con --aplicar para guardarlos.`);
  } else if (sinArchivo) {
    console.log("\nCredenciales provisorias (nombre, email, contraseña):\n" + lineas.join("\n"));
  } else {
    mkdirSync(".data", { recursive: true });
    const archivo = ".data/usuarios-vendedores.txt";
    appendFileSync(archivo, `# ${new Date().toISOString()} · nombre, email, contraseña provisoria\n${lineas.join("\n")}\n`, "utf8");
    console.log(`\nContraseñas provisorias guardadas en ${archivo}. Entregarlas y pedir que las cambien (o cambiarlas en /usuarios).`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
