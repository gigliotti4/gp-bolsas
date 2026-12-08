import type { OrdenPayload } from "@/lib/ot/input";
import type { OrdenCompleta } from "@/lib/ordenes";

/** Convierte una OT guardada en los datos iniciales del editor. */
export function aInicialOrden(orden: OrdenCompleta): OrdenPayload {
  const { o } = orden;
  return {
    clienteId: o.clienteId,
    presupuestoId: o.presupuestoId,
    presupuestoItemId: o.presupuestoItemId,
    oc: o.oc ?? "",
    trabajo: o.trabajo,
    codigoInterno: o.codigoInterno ?? "",
    fechaEntrega: o.fechaEntrega,
    datos: o.datos,
  };
}
