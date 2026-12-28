import type { PedidoWebFila } from "@/db/schema";
import { CON_FACTURA_WEB, CONDICION_WEB } from "@/lib/cotizador-web";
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

/**
 * Precarga del editor desde un pedido del cotizador web: la bolsa, la cantidad y el contacto en las notas.
 * Si ya es cliente (por el CUIT, `coincidenciaPorCuit`) llega `clienteId` y queda elegido; si no, se propone el alta.
 */
export function inicialDesdePedidoWeb(p: PedidoWebFila, clienteId: number | null = null): InicialEditor {
  const contacto = [
    `Pedido web #${p.id}: ${p.nombre}`,
    p.empresa && `Empresa: ${p.empresa}`,
    `Tel./WhatsApp: ${p.telefono}`,
    p.email && `Email: ${p.email}`,
    p.cuit && `CUIT: ${p.cuit}`,
    p.comentario && `Comentario: ${p.comentario}`,
  ].filter(Boolean);
  const alta = clienteId
    ? {}
    : {
        altaClienteSugerida: p.empresa ?? p.nombre,
        datosClienteSugeridos: {
          cuit: p.cuit ?? undefined,
          telefono: p.telefono,
          email: p.email ?? undefined,
          contacto: p.empresa ? p.nombre : undefined,
          canal: "web",
        },
      };
  return {
    clienteId,
    pedidoWebId: p.id,
    ...alta,
    condicion: CONDICION_WEB,
    conFactura: CON_FACTURA_WEB,
    validezDias: 7,
    notas: contacto.join("\n"),
    // Cliente nuevo de la web: si se imprime, se cobra el polimero (el diseño es nuevo). Con un cliente
    // elegido el editor lo decide como siempre: se cobra si todavia no compro.
    cobraPolimero: p.polimero > 0,
    items: [{ descripcion: "", codigoInterno: "", cantidad: p.cantidad, entrada: p.entrada }],
  };
}
