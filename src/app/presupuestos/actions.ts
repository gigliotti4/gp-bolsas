"use server";

import { and, desc, eq, like } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { ESTADOS_PRESUPUESTO, clientes, presupuestoItems, presupuestos } from "@/db/schema";
import { getUsuarioActual } from "@/lib/auth";
import { calcularPresupuesto, presupuestoSchema, type ItemCalculado } from "@/lib/presupuesto-input";
import { aContextoPublico, contextoCotizacion, type ContextoPublico } from "@/lib/parametros";

export type GuardarState =
  | {
      error?: string;
      erroresItems?: { item: number; mensaje: string }[];
      /** Si cambiaron el dolar o los parametros: los datos nuevos para recalcular en pantalla. */
      contextoNuevo?: ContextoPublico;
    }
  | undefined;

function esViolacionUnica(e: unknown): boolean {
  const c = e as { code?: string; cause?: { code?: string } };
  return c?.code === "23505" || c?.cause?.code === "23505";
}

function filasItems(presupuestoId: number, items: ItemCalculado[]) {
  return items.map((it, i) => ({
    presupuestoId,
    orden: i + 1,
    descripcion: it.descripcion === "" ? null : it.descripcion,
    codigoInterno: it.codigoInterno === "" ? null : it.codigoInterno,
    entrada: it.entrada,
    resultado: it.resultado,
    cantidad: it.cantidad,
    precio: it.precio,
  }));
}

export async function guardarPresupuesto(
  _prev: GuardarState,
  formData: FormData,
): Promise<GuardarState> {
  const usuario = await getUsuarioActual();

  let crudo: unknown;
  try {
    crudo = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "No se pudo leer el presupuesto. Recargá la página e intentá de nuevo." };
  }
  const r = presupuestoSchema.safeParse(crudo);
  if (!r.success) {
    return { error: r.error.issues[0]?.message ?? "Datos inválidos." };
  }
  const p = r.data;

  const [cliente] = await db.select().from(clientes).where(eq(clientes.id, p.clienteId)).limit(1);
  if (!cliente || !cliente.activo) return { error: "El cliente elegido no existe o está inactivo." };

  // Siempre se recalcula con los parametros y el dolar de este momento.
  const ctx = await contextoCotizacion();
  const cambio =
    ctx.parametros.id !== p.parametrosId || Math.abs(ctx.dolar.venta - p.dolar) > 0.005;
  if (cambio) {
    return {
      error:
        "Cambió el dólar o los parámetros mientras armabas el presupuesto. Se actualizaron los precios: revisalos y guardá de nuevo.",
      contextoNuevo: aContextoPublico(ctx),
    };
  }

  const calculo = calcularPresupuesto(p, ctx.tarifas);
  if (!calculo.ok) return { erroresItems: calculo.errores };

  // Edicion de un borrador existente: se reemplazan cabecera e items.
  const idEditado = formData.get("presupuestoId");
  if (idEditado !== null) {
    const id = Number(idEditado);
    if (!Number.isInteger(id)) return { error: "Presupuesto inválido." };
    const [actual] = await db.select().from(presupuestos).where(eq(presupuestos.id, id)).limit(1);
    if (!actual) return { error: "El presupuesto no existe." };
    if (actual.estado !== "borrador") {
      return { error: "Solo se pueden editar presupuestos en borrador. Usá Duplicar para crear uno nuevo." };
    }
    await db.transaction(async (tx) => {
      await tx
        .update(presupuestos)
        .set({
          clienteId: p.clienteId,
          parametrosId: ctx.parametros.id,
          condicion: p.condicion,
          conFactura: p.conFactura,
          dolar: ctx.dolar.venta,
          validezDias: p.validezDias,
          notas: p.notas === "" ? null : p.notas,
          actualizadoEn: new Date(),
        })
        .where(eq(presupuestos.id, id));
      await tx.delete(presupuestoItems).where(eq(presupuestoItems.presupuestoId, id));
      await tx.insert(presupuestoItems).values(filasItems(id, calculo.items));
    });
    revalidatePath("/presupuestos");
    revalidatePath(`/presupuestos/${id}`);
    redirect(`/presupuestos/${id}`);
  }

  const anio = new Date().getFullYear();
  let nuevoId: number | null = null;

  for (let intento = 0; intento < 4 && nuevoId === null; intento++) {
    try {
      nuevoId = await db.transaction(async (tx) => {
        const [ultimo] = await tx
          .select({ numero: presupuestos.numero })
          .from(presupuestos)
          .where(like(presupuestos.numero, `${anio}-%`))
          .orderBy(desc(presupuestos.numero))
          .limit(1);
        const siguiente = ultimo ? Number(ultimo.numero.split("-")[1]) + 1 : 1;
        const numero = `${anio}-${String(siguiente).padStart(4, "0")}`;

        const [pres] = await tx
          .insert(presupuestos)
          .values({
            numero,
            clienteId: p.clienteId,
            vendedorId: usuario.id,
            parametrosId: ctx.parametros.id,
            condicion: p.condicion,
            conFactura: p.conFactura,
            dolar: ctx.dolar.venta,
            validezDias: p.validezDias,
            notas: p.notas === "" ? null : p.notas,
          })
          .returning({ id: presupuestos.id });

        await tx.insert(presupuestoItems).values(filasItems(pres.id, calculo.items));
        return pres.id;
      });
    } catch (e) {
      // Dos usuarios guardando a la vez pueden pedir el mismo numero: se reintenta.
      if (!esViolacionUnica(e) || intento === 3) throw e;
    }
  }

  revalidatePath("/presupuestos");
  redirect(`/presupuestos/${nuevoId}`);
}

export async function cambiarEstadoPresupuesto(formData: FormData) {
  await getUsuarioActual();
  const id = Number(formData.get("id"));
  const estado = String(formData.get("estado"));
  if (!Number.isInteger(id)) return;
  if (!(ESTADOS_PRESUPUESTO as readonly string[]).includes(estado)) return;
  await db
    .update(presupuestos)
    .set({ estado: estado as (typeof ESTADOS_PRESUPUESTO)[number], actualizadoEn: new Date() })
    .where(and(eq(presupuestos.id, id)));
  revalidatePath("/presupuestos");
  revalidatePath(`/presupuestos/${id}`);
}
