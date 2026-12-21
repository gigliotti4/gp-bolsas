"use server";

import { and, eq, ne, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { maquinas, pantallas } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { numeroDeTexto } from "@/lib/facturacion";
import { maquinaDesdeCampos } from "@/lib/maquinas";
import { esViolacionUnica } from "@/lib/db-errores";
import { ETIQUETA_SECTOR, SECTORES, type Sector } from "@/lib/ot/opciones";
import { generarCodigo } from "@/lib/pantalla";

export type MaquinaState = { error?: string; ok?: string } | undefined;

const texto = (f: FormData, campo: string) => String(f.get(campo) ?? "");

function revalidar() {
  revalidatePath("/maquinas");
  revalidatePath("/produccion");
}

async function maquinaRepetida(nombre: string, excepto?: number) {
  const r = await db
    .select({ id: maquinas.id })
    .from(maquinas)
    .where(and(sql`lower(${maquinas.nombre}) = lower(${nombre})`, excepto ? ne(maquinas.id, excepto) : undefined));
  return r.length > 0;
}

function leerMaquina(f: FormData, sector: string) {
  return maquinaDesdeCampos({
    nombre: texto(f, "nombre"),
    sector,
    codigo: texto(f, "codigo"),
    horasPorDia: numeroDeTexto(texto(f, "horasPorDia")),
    diasPorSemana: numeroDeTexto(texto(f, "diasPorSemana")),
    principal: f.get("principal") === "on",
    activa: f.get("activa") === "on",
  });
}

export async function crearMaquina(_prev: MaquinaState, formData: FormData): Promise<MaquinaState> {
  await requerirPermiso("produccion.control");
  const r = leerMaquina(formData, texto(formData, "sector"));
  if (!r.success) return { error: r.error.issues[0].message };
  if (await maquinaRepetida(r.data.nombre)) return { error: "Ya hay una máquina con ese nombre." };
  // Va al final de su sector en los listados.
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${maquinas.orden}), 0)` }).from(maquinas);
  try {
    await db.insert(maquinas).values({ ...r.data, orden: Number(max) + 1 });
  } catch (e) {
    if (esViolacionUnica(e)) return { error: "Ya hay una máquina con ese nombre." };
    throw e;
  }
  revalidar();
  return { ok: `Máquina ${r.data.nombre} creada.` };
}

/** El sector no cambia: las etapas ya hechas en la maquina son de ese sector. */
export async function guardarMaquina(_prev: MaquinaState, formData: FormData): Promise<MaquinaState> {
  await requerirPermiso("produccion.control");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return { error: "Máquina inválida." };
  const [actual] = await db.select({ sector: maquinas.sector }).from(maquinas).where(eq(maquinas.id, id)).limit(1);
  if (!actual) return { error: "La máquina no existe." };
  const r = leerMaquina(formData, actual.sector);
  if (!r.success) return { error: r.error.issues[0].message };
  if (await maquinaRepetida(r.data.nombre, id)) return { error: "Ya hay una máquina con ese nombre." };
  const { sector: _sector, ...cambios } = r.data;
  void _sector;
  try {
    await db.update(maquinas).set(cambios).where(eq(maquinas.id, id));
  } catch (e) {
    if (esViolacionUnica(e)) return { error: "Ya hay una máquina con ese nombre." };
    throw e;
  }
  revalidar();
  return { ok: "Guardado." };
}

// --- Pantallas de TV ---------------------------------------------------------

export type PantallaState = { error?: string; ok?: string } | undefined;

/** Pantalla nueva para un sector, con su codigo al azar (reintenta si el codigo ya existe). */
export async function crearPantalla(_prev: PantallaState, formData: FormData): Promise<PantallaState> {
  await requerirPermiso("produccion.control");
  const sector = texto(formData, "sector");
  if (!(SECTORES as readonly string[]).includes(sector)) return { error: "Elegí el sector de la pantalla." };
  const nombre = texto(formData, "nombre").trim().slice(0, 60) || `TV ${ETIQUETA_SECTOR[sector as Sector]}`;
  for (let intento = 0; intento < 3; intento++) {
    try {
      await db.insert(pantallas).values({ nombre, sector: sector as Sector, codigo: generarCodigo() });
      revalidatePath("/maquinas");
      return { ok: `Pantalla ${nombre} creada. Abrí el enlace en la tele o escribí el código en /tv.` };
    } catch (e) {
      if (!esViolacionUnica(e)) throw e;
    }
  }
  return { error: "No se pudo generar el código. Probá de nuevo." };
}

/** Codigo nuevo: la tele que tenia el anterior deja de ver la pantalla hasta que se le cargue este. */
export async function cambiarCodigoPantalla(formData: FormData): Promise<void> {
  await requerirPermiso("produccion.control");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  for (let intento = 0; intento < 3; intento++) {
    try {
      await db.update(pantallas).set({ codigo: generarCodigo(), ultimoAccesoEn: null }).where(eq(pantallas.id, id));
      break;
    } catch (e) {
      if (!esViolacionUnica(e)) throw e;
    }
  }
  revalidatePath("/maquinas");
}

/** Quita la pantalla: la tele deja de verla en el proximo refresco. */
export async function quitarPantalla(formData: FormData): Promise<void> {
  await requerirPermiso("produccion.control");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await db.delete(pantallas).where(eq(pantallas.id, id));
  revalidatePath("/maquinas");
}
