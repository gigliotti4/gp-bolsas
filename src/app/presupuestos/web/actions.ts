"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { pedidosWeb } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";

/** Descarta un pedido web nuevo (spam, prueba o consulta que no sigue). */
export async function descartarPedidoWeb(formData: FormData) {
  const usuario = await requerirPermiso("presupuestos.editar");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await db
    .update(pedidosWeb)
    .set({ estado: "descartado", atendidoPor: usuario.id, atendidoEn: new Date() })
    .where(and(eq(pedidosWeb.id, id), eq(pedidosWeb.estado, "nuevo")));
  revalidatePath("/presupuestos/web");
  revalidatePath("/presupuestos");
}

/** Vuelve un pedido descartado a la bandeja. */
export async function reabrirPedidoWeb(formData: FormData) {
  await requerirPermiso("presupuestos.editar");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  await db
    .update(pedidosWeb)
    .set({ estado: "nuevo", atendidoPor: null, atendidoEn: null })
    .where(and(eq(pedidosWeb.id, id), eq(pedidosWeb.estado, "descartado")));
  revalidatePath("/presupuestos/web");
  revalidatePath("/presupuestos");
}
