import type { Condicion } from "@/lib/pricing/types";
import type { PresupuestoCompleto } from "@/lib/presupuestos";
import type { InicialEditor } from "./nuevo/EditorPresupuesto";

/** Convierte un presupuesto guardado en los datos iniciales del editor. */
export function aInicialEditor(pres: PresupuestoCompleto, editar: boolean): InicialEditor {
  return {
    presupuestoId: editar ? pres.p.id : undefined,
    clienteId: pres.p.clienteId,
    condicion: pres.p.condicion as Condicion,
    conFactura: pres.p.conFactura,
    validezDias: pres.p.validezDias,
    notas: pres.p.notas ?? "",
    // Al duplicar no se vuelve a cobrar el polimero: el diseño ya existe.
    cobraPolimero: editar ? pres.p.cobraPolimero : false,
    items: pres.items.map((it) => ({
      descripcion: it.descripcion ?? "",
      codigoInterno: it.codigoInterno ?? "",
      cantidad: it.cantidad,
      entrada: it.entrada,
    })),
  };
}
