import bcrypt from "bcryptjs";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { crearDb } from "../src/db/client";
import { ROLES, usuarios, vendedores } from "../src/db/schema";
import { SECTORES } from "../src/lib/ot/opciones";
import { PERMISOS, PERMISOS_POR_ROL, permisosAGuardar, type Permiso } from "../src/lib/permisos";
import { contrasenaProvisoria } from "../src/lib/usuarios-vendedores";

/**
 * Deja los usuarios como dice una lista JSON: crea los que faltan y actualiza
 * nombre, email, rol, sector, permisos y activo de los que ya existen.
 *
 *   npx tsx --env-file-if-exists=.env.local --env-file=.env.pruebas.local scripts/sincronizar-usuarios.ts .data/usuarios-fabrica.json            # muestra que haria
 *   npx tsx --env-file-if-exists=.env.local --env-file=.env.pruebas.local scripts/sincronizar-usuarios.ts .data/usuarios-fabrica.json --aplicar  # guarda
 *
 * Cada entrada se busca por email; si no aparece y trae `vendedor` (nombre en la
 * tabla vendedores, p. ej. "Gelpi, Delfina"), por la cuenta vinculada a ese
 * vendedor, asi se le cambia el email provisorio por el real. `permisosExtra` se
 * suma a los del rol; `permisos` los reemplaza. No borra usuarios ni toca los que
 * no estan en la lista. Las contrasenas de los nuevos van a .data/usuarios-fabrica.txt.
 * La lista lleva emails personales: guardarla en .data (ignorada por git).
 */

const entrada = z
  .object({
    nombre: z.string().trim().min(1),
    /** Opcional si trae `vendedor` y la cuenta ya existe: se conserva el email actual. */
    email: z.string().trim().toLowerCase().email().optional(),
    rol: z.enum(ROLES),
    sector: z.enum(SECTORES).optional(),
    vendedor: z.string().trim().min(1).optional(),
    permisos: z.array(z.enum(PERMISOS)).optional(),
    permisosExtra: z.array(z.enum(PERMISOS)).optional(),
    activo: z.boolean().default(true),
  })
  .refine((e) => e.email || e.vendedor, { message: "sin email hace falta `vendedor` para encontrar la cuenta" })
  .refine((e) => e.rol !== "operario" || e.sector, { message: "un operario necesita sector" })
  .refine((e) => !(e.permisos && e.permisosExtra), { message: "usar permisos o permisosExtra, no los dos" });

type Entrada = z.infer<typeof entrada>;

const normalizar = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function permisosDe(e: Entrada): Permiso[] | null {
  if (e.rol === "admin") return null;
  const base = PERMISOS_POR_ROL[e.rol];
  const elegidos = e.permisos ?? [...base, ...(e.permisosExtra ?? [])];
  return permisosAGuardar(e.rol, elegidos);
}

async function main() {
  const ruta = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!ruta) throw new Error("Falta la ruta de la lista JSON.");
  const aplicar = process.argv.includes("--aplicar");
  const lista = z.array(entrada).parse(JSON.parse(readFileSync(ruta, "utf8")));

  const emails = lista.flatMap((e) => (e.email ? [e.email] : []));
  const repetido = emails.find((m, i) => emails.indexOf(m) !== i);
  if (repetido) throw new Error(`Email repetido en la lista: ${repetido}`);

  if (!process.env.DATABASE_URL) throw new Error("Sin DATABASE_URL: este script es para Postgres (rama de pruebas o produccion).");
  console.log(`Base: ${new URL(process.env.DATABASE_URL).hostname}${aplicar ? "" : "  (simulacion, sin --aplicar)"}\n`);

  const db = crearDb();
  const existentes = await db.select().from(usuarios);
  const vends = await db.select({ id: vendedores.id, nombre: vendedores.nombre }).from(vendedores);
  const nuevas: string[] = [];

  for (const e of lista) {
    let vendedorId: number | null = null;
    if (e.vendedor) {
      const v = vends.find((x) => normalizar(x.nombre) === normalizar(e.vendedor!));
      if (!v) throw new Error(`No hay vendedor "${e.vendedor}" (para ${e.nombre}).`);
      vendedorId = v.id;
    }
    const actual =
      (e.email ? existentes.find((u) => u.email.toLowerCase() === e.email) : undefined) ??
      (vendedorId !== null ? existentes.find((u) => u.vendedorId === vendedorId) : undefined);
    if (!actual && !e.email) throw new Error(`${e.nombre}: no tiene cuenta y la lista no trae email para crearla.`);

    const fila = {
      nombre: e.nombre,
      email: e.email ?? actual!.email,
      rol: e.rol,
      sector: e.rol === "operario" ? e.sector! : null,
      // Como /usuarios: el vinculo con el vendedor es solo del rol vendedor.
      vendedorId: e.rol === "vendedor" ? (vendedorId ?? actual?.vendedorId ?? null) : null,
      permisos: permisosDe(e),
      activo: e.activo,
    };

    if (actual) {
      const cambios = (Object.keys(fila) as (keyof typeof fila)[]).filter(
        (k) => JSON.stringify(actual[k] ?? null) !== JSON.stringify(fila[k] ?? null),
      );
      if (cambios.length === 0) {
        console.log(`= ${e.nombre}: sin cambios`);
        continue;
      }
      console.log(`~ ${e.nombre} (#${actual.id}): ${cambios.map((k) => `${k} ${JSON.stringify(actual[k])} -> ${JSON.stringify(fila[k])}`).join("; ")}`);
      if (aplicar) await db.update(usuarios).set(fila).where(eq(usuarios.id, actual.id));
    } else {
      console.log(`+ ${e.nombre} <${fila.email}> rol ${e.rol}${fila.sector ? `, sector ${fila.sector}` : ""}${fila.permisos ? `, permisos ${fila.permisos.join(" ")}` : ""}`);
      if (aplicar) {
        const pass = contrasenaProvisoria();
        await db.insert(usuarios).values({ ...fila, passwordHash: await bcrypt.hash(pass, 12) });
        nuevas.push(`${e.nombre}\t${fila.email}\t${pass}`);
      }
    }
  }

  if (!aplicar) {
    console.log("\nSimulacion: no se guardo nada. Volve a correr con --aplicar.");
  } else if (nuevas.length) {
    mkdirSync(".data", { recursive: true });
    const archivo = ".data/usuarios-fabrica.txt";
    const base = new URL(process.env.DATABASE_URL).hostname;
    appendFileSync(archivo, `# ${new Date().toISOString()} · ${base} · nombre, email, contraseña provisoria\n${nuevas.join("\n")}\n`, "utf8");
    console.log(`\nContraseñas de los ${nuevas.length} usuario(s) nuevos en ${archivo}.`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e instanceof z.ZodError ? z.prettifyError(e) : e);
  process.exit(1);
});
