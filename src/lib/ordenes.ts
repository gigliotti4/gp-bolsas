import "server-only";
import { and, desc, eq, inArray, like, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  clientes,
  ordenesTrabajo,
  presupuestoItems,
  presupuestos,
  usuarios,
  type Cliente,
  type OrdenTrabajo,
} from "@/db/schema";
import { otDesdeNotaVenta, type OrigenPresupuesto } from "@/lib/ot/desde-presupuesto";
import { calcularOt } from "@/lib/ot/calculo";
import { prefijoMes, siguienteNumero, ultimoNumero } from "@/lib/ot/numero";
import { registrarHistorial } from "@/lib/historial-datos";
import type { EstadoOt } from "@/lib/ot/opciones";
import type { EstadoPresupuesto } from "@/lib/presupuesto-estados";

export type OrdenCompleta = {
  o: OrdenTrabajo;
  cliente: Cliente;
  creadoPor: string;
  presupuesto: { id: number; numero: string } | null;
};

/** Orden con cliente, usuario que la creo y presupuesto de origen. Null si no existe. */
export async function cargarOrden(id: number): Promise<OrdenCompleta | null> {
  const [fila] = await db
    .select({
      o: ordenesTrabajo,
      cliente: clientes,
      creadoPor: usuarios.nombre,
      presupuestoId: presupuestos.id,
      presupuestoNumero: presupuestos.numero,
    })
    .from(ordenesTrabajo)
    .innerJoin(clientes, eq(ordenesTrabajo.clienteId, clientes.id))
    .innerJoin(usuarios, eq(ordenesTrabajo.creadoPor, usuarios.id))
    .leftJoin(presupuestos, eq(ordenesTrabajo.presupuestoId, presupuestos.id))
    .where(eq(ordenesTrabajo.id, id))
    .limit(1);
  if (!fila) return null;
  return {
    o: fila.o,
    cliente: fila.cliente,
    creadoPor: fila.creadoPor,
    presupuesto:
      fila.presupuestoId !== null && fila.presupuestoNumero !== null
        ? { id: fila.presupuestoId, numero: fila.presupuestoNumero }
        : null,
  };
}

export type OrigenCargado = OrigenPresupuesto & {
  presupuestoNumero: string;
  presupuestoEstado: EstadoPresupuesto;
  /** Quien hizo el presupuesto, para el alcance (presupuestos.todos). */
  presupuestoVendedorId: number;
  orden: number;
};

/** Item de presupuesto con lo necesario para precargar una OT. Null si no existe. */
export async function cargarOrigenPresupuesto(itemId: number): Promise<OrigenCargado | null> {
  const [f] = await db
    .select({
      presupuestoId: presupuestos.id,
      presupuestoNumero: presupuestos.numero,
      presupuestoEstado: presupuestos.estado,
      presupuestoVendedorId: presupuestos.vendedorId,
      clienteId: presupuestos.clienteId,
      orden: presupuestoItems.orden,
      descripcion: presupuestoItems.descripcion,
      codigoInterno: presupuestoItems.codigoInterno,
      cantidad: presupuestoItems.cantidad,
      entrada: presupuestoItems.entrada,
      resultado: presupuestoItems.resultado,
    })
    .from(presupuestoItems)
    .innerJoin(presupuestos, eq(presupuestoItems.presupuestoId, presupuestos.id))
    .where(eq(presupuestoItems.id, itemId))
    .limit(1);
  if (!f) return null;
  return {
    presupuestoId: f.presupuestoId,
    presupuestoItemId: itemId,
    presupuestoNumero: f.presupuestoNumero,
    presupuestoEstado: f.presupuestoEstado,
    presupuestoVendedorId: f.presupuestoVendedorId,
    clienteId: f.clienteId,
    orden: f.orden,
    descripcion: f.descripcion,
    codigoInterno: f.codigoInterno,
    cantidad: f.cantidad,
    entrada: f.entrada,
    resultado: { kgPor1000m: f.resultado.kgPor1000m, unidPor1000m: f.resultado.unidPor1000m },
  };
}

export type OrdenResumen = {
  id: number;
  numero: string;
  estado: EstadoOt;
  presupuestoItemId: number | null;
  trabajo: string;
};

/** OTs generadas a partir de un presupuesto, la mas nueva primero. */
export async function ordenesDePresupuesto(presupuestoId: number): Promise<OrdenResumen[]> {
  return db
    .select({
      id: ordenesTrabajo.id,
      numero: ordenesTrabajo.numero,
      estado: ordenesTrabajo.estado,
      presupuestoItemId: ordenesTrabajo.presupuestoItemId,
      trabajo: ordenesTrabajo.trabajo,
    })
    .from(ordenesTrabajo)
    .where(eq(ordenesTrabajo.presupuestoId, presupuestoId))
    .orderBy(desc(ordenesTrabajo.id));
}

export type OtsDeNota = { creadas: string[]; omitidas: { item: number; motivo: string }[] };

/**
 * Crea las OT de una nota de venta recien emitida, dentro de su transaccion:
 * una pendiente por cada renglon que sale de un item que todavia no tiene OT
 * (las canceladas no cuentan). Si choca el numero de OT, la transaccion entera
 * se reintenta (la nota ya reintenta por indice unico).
 */
export async function crearOtsDesdeNota(
  tx: Pick<typeof db, "select" | "insert">,
  nota: {
    numero: string;
    presupuestoId: number;
    clienteId: number;
    usuarioId: number;
    renglones: readonly { presupuestoItemId: number | null; cantidad: number; unidad: "Unid" | "Kg"; codigo: string | null; descripcion: string }[];
  },
  ahora = new Date(),
): Promise<OtsDeNota> {
  const salida: OtsDeNota = { creadas: [], omitidas: [] };
  const ids = [...new Set(nota.renglones.flatMap((r) => (r.presupuestoItemId === null ? [] : [r.presupuestoItemId])))];
  if (ids.length === 0) return salida;
  const [items, conOt] = await Promise.all([
    tx.select().from(presupuestoItems).where(inArray(presupuestoItems.id, ids)),
    tx
      .select({ itemId: ordenesTrabajo.presupuestoItemId })
      .from(ordenesTrabajo)
      .where(and(inArray(ordenesTrabajo.presupuestoItemId, ids), ne(ordenesTrabajo.estado, "cancelada"))),
  ]);
  const yaTienen = new Set(conOt.map((x) => x.itemId));
  const prefijo = prefijoMes(ahora);
  let ultimo = ultimoNumero(
    (await tx.select({ numero: ordenesTrabajo.numero }).from(ordenesTrabajo).where(like(ordenesTrabajo.numero, `${prefijo}-%`))).map((x) => x.numero),
  );
  const hechos = new Set<number>();
  for (const r of nota.renglones) {
    if (r.presupuestoItemId === null || yaTienen.has(r.presupuestoItemId) || hechos.has(r.presupuestoItemId)) continue;
    const it = items.find((x) => x.id === r.presupuestoItemId);
    if (!it) continue;
    hechos.add(it.id);
    const origen: OrigenPresupuesto = {
      presupuestoId: nota.presupuestoId,
      presupuestoItemId: it.id,
      clienteId: nota.clienteId,
      descripcion: it.descripcion,
      codigoInterno: it.codigoInterno,
      cantidad: it.cantidad,
      entrada: it.entrada,
      resultado: { kgPor1000m: it.resultado.kgPor1000m, unidPor1000m: it.resultado.unidPor1000m },
    };
    const ot = otDesdeNotaVenta(origen, r, ahora);
    if (!ot.ok) {
      salida.omitidas.push({ item: it.orden, motivo: ot.motivo });
      continue;
    }
    const o = ot.orden;
    const numero = siguienteNumero(prefijo, ultimo);
    ultimo = numero;
    const [fila] = await tx
      .insert(ordenesTrabajo)
      .values({
        numero,
        clienteId: o.clienteId,
        presupuestoId: nota.presupuestoId,
        presupuestoItemId: it.id,
        oc: o.oc === "" ? null : o.oc,
        trabajo: o.trabajo,
        codigoInterno: o.codigoInterno === "" ? null : o.codigoInterno,
        fechaEntrega: o.fechaEntrega,
        datos: o.datos,
        calculo: calcularOt(o.datos),
        creadoPor: nota.usuarioId,
      })
      .returning({ id: ordenesTrabajo.id });
    await registrarHistorial(tx, {
      entidad: "ot",
      entidadId: fila.id,
      accion: "crear",
      usuarioId: nota.usuarioId,
      resumen: `Creó la OT ${numero}: ${o.trabajo} (al emitir la nota de venta ${nota.numero})`,
    });
    salida.creadas.push(numero);
  }
  return salida;
}
