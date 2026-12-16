"use server";

import { and, eq, max } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { clientes, notasVenta, notasVentaItems, presupuestoEventos, presupuestoItems, presupuestos } from "@/db/schema";
import { registrarHistorial } from "@/lib/historial-datos";
import { requerirPermiso } from "@/lib/auth";
import { esViolacionUnica } from "@/lib/db-errores";
import {
  ESTADOS_PRESUPUESTO_CON_NV,
  PUNTO_VENTA_NOTA_VENTA,
  formatearNumeroNotaVenta,
  notaVentaSchema,
  siguienteNumeroNotaVenta,
  subtotalRenglon,
  totalNotaVenta,
} from "@/lib/nota-venta";
import { vendedorParaNota } from "@/lib/notas-venta";
import { presupuestoAlAlcance } from "@/lib/permisos";

export type NotaVentaState = { error?: string } | undefined;

/**
 * Emite la nota de venta de un presupuesto (lo que antes se hacia en iPN).
 * Numero correlativo con reintento si dos usuarios guardan a la vez. Si el
 * presupuesto no estaba aceptado, queda aceptado con el evento en la bitacora.
 */
export async function crearNotaVenta(_prev: NotaVentaState, formData: FormData): Promise<NotaVentaState> {
  const usuario = await requerirPermiso("presupuestos.editar");

  let crudo: unknown;
  try {
    crudo = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "No se pudo leer la nota de venta. Recargá la página e intentá de nuevo." };
  }
  const r = notaVentaSchema.safeParse(crudo);
  if (!r.success) {
    const issue = r.error.issues[0];
    const renglon = issue?.path[0] === "renglones" && typeof issue.path[1] === "number" ? `Renglón ${issue.path[1] + 1}: ` : "";
    return { error: `${renglon}${issue?.message ?? "Datos inválidos."}` };
  }
  const d = r.data;

  const [p] = await db
    .select({ estado: presupuestos.estado, vendedorId: presupuestos.vendedorId, clienteId: presupuestos.clienteId, clienteVendedor: clientes.vendedorId })
    .from(presupuestos)
    .innerJoin(clientes, eq(presupuestos.clienteId, clientes.id))
    .where(eq(presupuestos.id, d.presupuestoId))
    .limit(1);
  if (!p) return { error: "El presupuesto no existe." };
  if (!presupuestoAlAlcance(usuario, p.vendedorId)) return { error: "Ese presupuesto no es tuyo." };
  if (!(ESTADOS_PRESUPUESTO_CON_NV as readonly string[]).includes(p.estado)) {
    return { error: "Un presupuesto rechazado no lleva nota de venta. Volvelo a enviado primero." };
  }

  // Los renglones que vienen de items tienen que ser de este presupuesto.
  const idsItems = new Set(
    (await db.select({ id: presupuestoItems.id }).from(presupuestoItems).where(eq(presupuestoItems.presupuestoId, d.presupuestoId))).map((i) => i.id),
  );
  if (d.renglones.some((x) => x.presupuestoItemId !== null && !idsItems.has(x.presupuestoItemId))) {
    return { error: "Un renglón no corresponde a este presupuesto. Recargá la página." };
  }

  const vendedor = await vendedorParaNota(p.vendedorId, p.clienteVendedor);
  const total = totalNotaVenta(d.renglones);
  let notaId = 0;
  let numero = 0;
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const [u] = await db
        .select({ ultimo: max(notasVenta.numero) })
        .from(notasVenta)
        .where(eq(notasVenta.puntoVenta, PUNTO_VENTA_NOTA_VENTA));
      numero = siguienteNumeroNotaVenta(u?.ultimo ?? null);
      notaId = await db.transaction(async (tx) => {
        const [nota] = await tx
          .insert(notasVenta)
          .values({
            puntoVenta: PUNTO_VENTA_NOTA_VENTA,
            numero,
            presupuestoId: d.presupuestoId,
            clienteId: p.clienteId,
            fecha: d.fecha,
            vendedor,
            condicionVenta: d.condicionVenta,
            condicionEntrega: d.condicionEntrega,
            observaciones: d.observaciones === "" ? null : d.observaciones,
            total,
            creadoPor: usuario.id,
          })
          .returning({ id: notasVenta.id });
        await tx.insert(notasVentaItems).values(
          d.renglones.map((x, i) => ({
            notaId: nota.id,
            orden: i + 1,
            presupuestoItemId: x.presupuestoItemId,
            codigo: x.codigo === "" ? null : x.codigo,
            descripcion: x.descripcion,
            cantidad: x.cantidad,
            unidad: x.unidad,
            precio: x.precio,
            subtotal: subtotalRenglon(x.cantidad, x.precio),
          })),
        );
        await registrarHistorial(tx, {
          entidad: "presupuesto",
          entidadId: d.presupuestoId,
          accion: "nota_venta",
          usuarioId: usuario.id,
          resumen: `Emitió la nota de venta ${formatearNumeroNotaVenta(PUNTO_VENTA_NOTA_VENTA, numero)} por $ ${total.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        });
        // Emitir la nota de venta es la aceptacion del cliente.
        if (p.estado !== "aceptado") {
          const ahora = new Date();
          const filas = await tx
            .update(presupuestos)
            .set({ estado: "aceptado", estadoEn: ahora, actualizadoEn: ahora })
            .where(and(eq(presupuestos.id, d.presupuestoId), eq(presupuestos.estado, p.estado)))
            .returning({ id: presupuestos.id });
          if (filas.length > 0) {
            await tx.insert(presupuestoEventos).values({
              presupuestoId: d.presupuestoId,
              tipo: "estado",
              de: p.estado,
              a: "aceptado",
              nota: `Nota de venta ${formatearNumeroNotaVenta(PUNTO_VENTA_NOTA_VENTA, numero)}`,
              usuarioId: usuario.id,
              creadoEn: ahora,
            });
          }
        }
        return nota.id;
      });
      break;
    } catch (e) {
      // Dos usuarios emitiendo a la vez pueden pedir el mismo numero: se reintenta.
      if (!esViolacionUnica(e) || intento === 3) throw e;
    }
  }

  revalidatePath("/notas-venta");
  revalidatePath("/presupuestos");
  revalidatePath(`/presupuestos/${d.presupuestoId}`);
  revalidatePath("/");
  redirect(`/notas-venta/${notaId}`);
}

/** Anula la nota (no se borra: el numero queda usado, como en iPN). */
export async function anularNotaVenta(formData: FormData) {
  const usuario = await requerirPermiso("presupuestos.editar");
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id)) return;
  const [n] = await db
    .select({
      presupuestoId: notasVenta.presupuestoId,
      vendedorId: presupuestos.vendedorId,
      puntoVenta: notasVenta.puntoVenta,
      numero: notasVenta.numero,
    })
    .from(notasVenta)
    .innerJoin(presupuestos, eq(notasVenta.presupuestoId, presupuestos.id))
    .where(eq(notasVenta.id, id))
    .limit(1);
  if (!n || !presupuestoAlAlcance(usuario, n.vendedorId)) return;
  await db.transaction(async (tx) => {
    const filas = await tx
      .update(notasVenta)
      .set({ estado: "anulada", anuladaEn: new Date() })
      .where(and(eq(notasVenta.id, id), eq(notasVenta.estado, "emitida")))
      .returning({ id: notasVenta.id });
    if (filas.length === 0) return;
    await registrarHistorial(tx, {
      entidad: "presupuesto",
      entidadId: n.presupuestoId,
      accion: "nota_venta",
      usuarioId: usuario.id,
      resumen: `Anuló la nota de venta ${formatearNumeroNotaVenta(n.puntoVenta, n.numero)}`,
    });
  });
  revalidatePath("/notas-venta");
  revalidatePath(`/notas-venta/${id}`);
  revalidatePath(`/presupuestos/${n.presupuestoId}`);
}
