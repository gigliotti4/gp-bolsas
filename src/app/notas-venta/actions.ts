"use server";

import { and, eq, max, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { articulos, clientes, comprobantes, notasVenta, notasVentaItems, presupuestoEventos, presupuestoItems, presupuestos } from "@/db/schema";
import { codigosParaRenglones, numeroClienteTexto } from "@/lib/articulos-ipn";
import { contextoCodigos } from "@/lib/articulos";
import { registrarHistorial } from "@/lib/historial-datos";
import { requerirPermiso } from "@/lib/auth";
import { esViolacionUnica } from "@/lib/db-errores";
import {
  ESTADOS_PRESUPUESTO_CON_NV,
  PUNTO_VENTA_NOTA_VENTA,
  cambiosNotaVenta,
  datosClienteNvSchema,
  edicionNotaVentaSchema,
  formatearNumeroNotaVenta,
  notaVentaSchema,
  siguienteNumeroNotaVenta,
  subtotalRenglon,
  totalNotaVenta,
} from "@/lib/nota-venta";
import { vendedorParaNota } from "@/lib/notas-venta";
import { crearOtsDesdeNota } from "@/lib/ordenes";
import { presupuestoAlAlcance } from "@/lib/permisos";

export type NotaVentaState = { error?: string } | undefined;

/** Corta la transaccion si el presupuesto cambio de estado mientras se armaba la nota. */
class PresupuestoCambio extends Error {}

/** Corta la modificacion: la nota se anulo o el presupuesto se facturo mientras tanto. */
class NotaNoModificable extends Error {}

/**
 * Bloquea el presupuesto hasta el fin de la transaccion (registrar una factura
 * bloquea la misma fila) y dice si ya tiene facturas: con facturas la nota de
 * venta no se modifica ni se anula, el ajuste va por nota de credito o debito.
 */
async function bloquearYVerFacturas(tx: Pick<typeof db, "select">, presupuestoId: number): Promise<boolean> {
  await tx.select({ id: presupuestos.id }).from(presupuestos).where(eq(presupuestos.id, presupuestoId)).for("update");
  const [f] = await tx.select({ id: comprobantes.id }).from(comprobantes).where(eq(comprobantes.presupuestoId, presupuestoId)).limit(1);
  return f !== undefined;
}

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
    .select({
      estado: presupuestos.estado,
      vendedorId: presupuestos.vendedorId,
      clienteId: presupuestos.clienteId,
      conFactura: presupuestos.conFactura,
      clienteVendedor: clientes.vendedorId,
      clienteCodigo: clientes.codigo,
      razonSocial: clientes.razonSocial,
      nombreFantasia: clientes.nombreFantasia,
    })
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

  // Datos del cliente obligatorios: con factura CUIT y condicion de IVA, sin factura el documento.
  const dc = datosClienteNvSchema(p.conFactura).safeParse(d.cliente);
  if (!dc.success) return { error: `Datos del cliente: ${dc.error.issues[0]?.message ?? "revisalos."}` };
  const datosCliente = dc.data;
  const fichaCliente = {
    direccion: datosCliente.direccion,
    localidad: datosCliente.localidad,
    codigoPostal: datosCliente.codigoPostal,
    provincia: datosCliente.provincia === "" ? undefined : datosCliente.provincia,
    telefono: datosCliente.telefono,
    ...("cuit" in datosCliente
      ? { cuit: datosCliente.cuit, condicionIva: datosCliente.condicionIva }
      : { tipoDocumento: datosCliente.tipoDocumento, numeroDocumento: datosCliente.numeroDocumento }),
    actualizadoEn: new Date(),
  };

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
        // 0. El presupuesto sigue en el estado que se leyo (y queda bloqueado hasta el final).
        const [vigente] = await tx
          .select({ estado: presupuestos.estado })
          .from(presupuestos)
          .where(eq(presupuestos.id, d.presupuestoId))
          .for("update");
        if (!vigente || vigente.estado !== p.estado) throw new PresupuestoCambio();
        // Si mientras tanto se edito el borrador, sus items cambiaron de id.
        const vigentes = new Set(
          (await tx.select({ id: presupuestoItems.id }).from(presupuestoItems).where(eq(presupuestoItems.presupuestoId, d.presupuestoId))).map((i) => i.id),
        );
        if (d.renglones.some((x) => x.presupuestoItemId !== null && !vigentes.has(x.presupuestoItemId))) throw new PresupuestoCambio();

        // 1. Ficha del cliente con los datos que se completaron.
        await tx.update(clientes).set(fichaCliente).where(eq(clientes.id, p.clienteId));

        // 2. Numero de cliente (si no tenia) y codigo de articulo de cada renglon que sale de un item.
        // El lock serializa la asignacion del numero entre dos emisiones simultaneas.
        if (p.clienteCodigo === null || !/^\d+$/.test(p.clienteCodigo.trim())) await tx.execute(sql`select pg_advisory_xact_lock(7301)`);
        const ctx = await contextoCodigos(tx, { codigo: p.clienteCodigo, razonSocial: p.razonSocial, nombreFantasia: p.nombreFantasia });
        if (ctx.numeroNuevo) {
          await tx.update(clientes).set({ codigo: numeroClienteTexto(ctx.numeroCliente) }).where(eq(clientes.id, p.clienteId));
        }
        const codigos = codigosParaRenglones(
          ctx,
          d.renglones.map((x) => ({ codigo: x.codigo, conArticulo: x.presupuestoItemId !== null })),
        );
        const nuevos = d.renglones.flatMap((x, i) => {
          const c = codigos[i];
          return c.nuevo && c.codigo !== null ? [{ codigo: c.codigo, descripcion: x.descripcion, clienteId: p.clienteId, pendienteIpn: true }] : [];
        });
        if (nuevos.length > 0) await tx.insert(articulos).values(nuevos).onConflictDoNothing({ target: articulos.codigo });
        // El item del presupuesto queda con su codigo: la OT lo precarga.
        for (const [i, x] of d.renglones.entries()) {
          const codigo = codigos[i].codigo;
          if (x.presupuestoItemId !== null && codigo !== null) {
            await tx.update(presupuestoItems).set({ codigoInterno: codigo }).where(eq(presupuestoItems.id, x.presupuestoItemId));
          }
        }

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
            codigo: codigos[i].codigo,
            descripcion: x.descripcion,
            cantidad: x.cantidad,
            unidad: x.unidad,
            precio: x.precio,
            subtotal: subtotalRenglon(x.cantidad, x.precio),
          })),
        );
        // 3. Despues de la nota de venta va la OT: una pendiente por cada item que no tenga.
        const ots = await crearOtsDesdeNota(tx, {
          numero: formatearNumeroNotaVenta(PUNTO_VENTA_NOTA_VENTA, numero),
          presupuestoId: d.presupuestoId,
          clienteId: p.clienteId,
          usuarioId: usuario.id,
          renglones: d.renglones.map((x, i) => ({ ...x, codigo: codigos[i].codigo })),
        });
        await registrarHistorial(tx, {
          entidad: "presupuesto",
          entidadId: d.presupuestoId,
          accion: "nota_venta",
          usuarioId: usuario.id,
          resumen:
            `Emitió la nota de venta ${formatearNumeroNotaVenta(PUNTO_VENTA_NOTA_VENTA, numero)} por $ ${total.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` +
            "; completó los datos del cliente" +
            (ctx.numeroNuevo ? `; le asignó el número de cliente ${numeroClienteTexto(ctx.numeroCliente)}` : "") +
            (nuevos.length > 0 ? `; creó ${nuevos.length === 1 ? "el artículo" : "los artículos"} ${nuevos.map((a) => a.codigo).join(", ")}` : "") +
            (ots.creadas.length > 0 ? `; creó ${ots.creadas.length === 1 ? "la OT" : "las OT"} ${ots.creadas.join(", ")}` : "") +
            ots.omitidas.map((x) => `; la OT del ítem ${x.item} no se pudo crear sola (${x.motivo}): cargala desde el presupuesto`).join(""),
        });
        // Emitir la nota de venta es la aceptacion del cliente.
        if (p.estado !== "aceptado") {
          const ahora = new Date();
          const filas = await tx
            .update(presupuestos)
            .set({ estado: "aceptado", estadoEn: ahora, actualizadoEn: ahora })
            .where(and(eq(presupuestos.id, d.presupuestoId), eq(presupuestos.estado, p.estado)))
            .returning({ id: presupuestos.id });
          if (filas.length === 0) throw new PresupuestoCambio();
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
        return nota.id;
      });
      break;
    } catch (e) {
      if (e instanceof PresupuestoCambio) {
        return { error: "El presupuesto cambió (de estado o de ítems) mientras armabas la nota de venta. Recargá la página." };
      }
      // Dos usuarios emitiendo a la vez pueden pedir el mismo numero: se reintenta.
      if (!esViolacionUnica(e) || intento === 3) throw e;
    }
  }

  revalidatePath("/notas-venta");
  revalidatePath("/presupuestos");
  revalidatePath(`/presupuestos/${d.presupuestoId}`);
  revalidatePath("/");
  revalidatePath("/clientes");
  revalidatePath(`/clientes/${p.clienteId}`);
  revalidatePath("/articulos");
  revalidatePath("/ordenes");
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
    // Facturada, anularla cambiaria lo que se factura: va por nota de credito o debito.
    if (await bloquearYVerFacturas(tx, n.presupuestoId)) return;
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

/**
 * Modifica una nota emitida (p. ej. produccion saco mas unidades): mismo
 * numero, renglones y total nuevos. Solo mientras el presupuesto no tenga
 * facturas: despues el ajuste va por nota de credito o debito.
 */
export async function editarNotaVenta(_prev: NotaVentaState, formData: FormData): Promise<NotaVentaState> {
  const usuario = await requerirPermiso("presupuestos.editar");

  let crudo: unknown;
  try {
    crudo = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return { error: "No se pudo leer la nota de venta. Recargá la página e intentá de nuevo." };
  }
  const r = edicionNotaVentaSchema.safeParse(crudo);
  if (!r.success) {
    const issue = r.error.issues[0];
    const renglon = issue?.path[0] === "renglones" && typeof issue.path[1] === "number" ? `Renglón ${issue.path[1] + 1}: ` : "";
    return { error: `${renglon}${issue?.message ?? "Datos inválidos."}` };
  }
  const d = r.data;

  const [n] = await db
    .select({ presupuestoId: notasVenta.presupuestoId, vendedorId: presupuestos.vendedorId, estado: notasVenta.estado })
    .from(notasVenta)
    .innerJoin(presupuestos, eq(notasVenta.presupuestoId, presupuestos.id))
    .where(eq(notasVenta.id, d.notaId))
    .limit(1);
  if (!n) return { error: "La nota de venta no existe." };
  if (!presupuestoAlAlcance(usuario, n.vendedorId)) return { error: "Esa nota de venta no es tuya." };
  if (n.estado !== "emitida") return { error: "Una nota anulada no se puede modificar." };

  const idsItems = new Set(
    (await db.select({ id: presupuestoItems.id }).from(presupuestoItems).where(eq(presupuestoItems.presupuestoId, n.presupuestoId))).map((i) => i.id),
  );
  if (d.renglones.some((x) => x.presupuestoItemId !== null && !idsItems.has(x.presupuestoItemId))) {
    return { error: "Un renglón no corresponde al presupuesto de la nota. Recargá la página." };
  }

  const total = totalNotaVenta(d.renglones);
  try {
    await db.transaction(async (tx) => {
      // La nota queda bloqueada hasta el final: nadie la anula ni la modifica a la vez.
      const [nota] = await tx.select().from(notasVenta).where(eq(notasVenta.id, d.notaId)).for("update");
      if (!nota || nota.estado !== "emitida") throw new NotaNoModificable("La nota de venta se anuló mientras la modificabas.");
      if (await bloquearYVerFacturas(tx, nota.presupuestoId)) {
        throw new NotaNoModificable("El presupuesto ya tiene facturas registradas: el ajuste va por nota de crédito o débito.");
      }
      const previos = await tx.select().from(notasVentaItems).where(eq(notasVentaItems.notaId, nota.id)).orderBy(notasVentaItems.orden);
      // Los renglones que salen de un item conservan su codigo de articulo.
      const codigoDeItem = new Map(previos.flatMap((x) => (x.presupuestoItemId !== null ? [[x.presupuestoItemId, x.codigo] as const] : [])));
      const observaciones = d.observaciones === "" ? null : d.observaciones;

      await tx
        .update(notasVenta)
        .set({ fecha: d.fecha, condicionVenta: d.condicionVenta, condicionEntrega: d.condicionEntrega, observaciones, total })
        .where(eq(notasVenta.id, nota.id));
      await tx.delete(notasVentaItems).where(eq(notasVentaItems.notaId, nota.id));
      await tx.insert(notasVentaItems).values(
        d.renglones.map((x, i) => ({
          notaId: nota.id,
          orden: i + 1,
          presupuestoItemId: x.presupuestoItemId,
          codigo: x.presupuestoItemId !== null && codigoDeItem.has(x.presupuestoItemId) ? codigoDeItem.get(x.presupuestoItemId)! : x.codigo === "" ? null : x.codigo,
          descripcion: x.descripcion,
          cantidad: x.cantidad,
          unidad: x.unidad,
          precio: x.precio,
          subtotal: subtotalRenglon(x.cantidad, x.precio),
        })),
      );

      const cambios = cambiosNotaVenta(
        { ...nota, renglones: previos },
        { fecha: d.fecha, condicionVenta: d.condicionVenta, condicionEntrega: d.condicionEntrega, observaciones, total, renglones: d.renglones },
      );
      const numero = formatearNumeroNotaVenta(nota.puntoVenta, nota.numero);
      const fmt = (x: number) => `$ ${x.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
      await registrarHistorial(tx, {
        entidad: "presupuesto",
        entidadId: nota.presupuestoId,
        accion: "nota_venta",
        usuarioId: usuario.id,
        resumen:
          `Modificó la nota de venta ${numero}` +
          (Math.abs(nota.total - total) >= 0.005 ? `: total ${fmt(nota.total)} → ${fmt(total)}` : cambios.length === 0 ? " (sin cambios)" : ""),
        cambios,
      });
    });
  } catch (e) {
    if (e instanceof NotaNoModificable) return { error: e.message };
    throw e;
  }

  revalidatePath("/notas-venta");
  revalidatePath(`/notas-venta/${d.notaId}`);
  revalidatePath("/presupuestos");
  revalidatePath(`/presupuestos/${n.presupuestoId}`);
  revalidatePath("/");
  redirect(`/notas-venta/${d.notaId}`);
}
