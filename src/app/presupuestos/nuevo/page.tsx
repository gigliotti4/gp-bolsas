import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { and, asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { articulosParaEditor, codigosUsadosEnPresupuestos } from "@/lib/articulos";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { coincidenciaPorCuit } from "@/lib/cliente-de-pedido";
import { formatearCuit } from "@/lib/cuit";
import { aContextoPublico, contextoCotizacion } from "@/lib/parametros";
import { clienteAlAlcance, presupuestoAlAlcance } from "@/lib/permisos";
import { cargarPedidoWeb, clientesPorCuit } from "@/lib/pedidos-web";
import { cargarPresupuesto, clientesConCompras } from "@/lib/presupuestos";
import { aInicialEditor, inicialDesdePedidoWeb } from "../inicial-editor";
import { EditorPresupuesto } from "./EditorPresupuesto";

export default function NuevoPresupuestoPage({ searchParams }: PageProps<"/presupuestos/nuevo">) {
  return (
    <AppShell active="/presupuestos" title="Nuevo presupuesto" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando cotizador…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/presupuestos/nuevo">["searchParams"] }) {
  const usuario = await requerirPermiso("presupuestos.editar");
  // Sin "clientes.todos" solo cotiza a sus clientes.
  const clientesVisibles = tienePermiso(usuario, "clientes.todos") ? undefined : eq(clientes.vendedorId, usuario.vendedorId ?? -1);
  const sp = await searchParams;
  const idDuplicar = typeof sp.duplicar === "string" ? Number(sp.duplicar) : NaN;
  const idPedidoWeb = typeof sp.pedidoWeb === "string" ? Number(sp.pedidoWeb) : NaN;

  const [ctx, filas, origen, articulos, codigosUsados, conCompras, pedidoWeb] = await Promise.all([
    contextoCotizacion(),
    db
      .select({
        id: clientes.id,
        razonSocial: clientes.razonSocial,
        codigo: clientes.codigo,
        nombreFantasia: clientes.nombreFantasia,
        cuit: clientes.cuit,
        condicionIva: clientes.condicionIva,
      })
      .from(clientes)
      .where(and(eq(clientes.activo, true), clientesVisibles))
      .orderBy(asc(clientes.razonSocial)),
    Number.isInteger(idDuplicar) ? cargarPresupuesto(idDuplicar) : Promise.resolve(null),
    articulosParaEditor(),
    codigosUsadosEnPresupuestos(),
    clientesConCompras(),
    Number.isInteger(idPedidoWeb) ? cargarPedidoWeb(idPedidoWeb) : Promise.resolve(null),
  ]);
  // Solo se presupuesta un pedido web que sigue en la bandeja.
  if (Number.isInteger(idPedidoWeb) && (!pedidoWeb || pedidoWeb.estado !== "nuevo")) notFound();
  // Si el CUIT del pedido es de un cliente que puede cotizar, ya queda elegido.
  const coincidencia = pedidoWeb?.cuit
    ? coincidenciaPorCuit(pedidoWeb.cuit, await clientesPorCuit([pedidoWeb.cuit]), (v) => clienteAlAlcance(usuario, v))
    : null;
  const clienteDelPedido = coincidencia?.tipo === "cliente" && coincidencia.clientes.length === 1 ? coincidencia.clientes[0] : null;

  // Solo se duplica un presupuesto que el usuario puede ver.
  if (origen && !presupuestoAlAlcance(usuario, origen.p.vendedorId)) notFound();

  const puedeCrearCliente = tienePermiso(usuario, "clientes.editar");
  if (filas.length === 0 && !puedeCrearCliente) {
    return (
      <p className="rounded-btn border border-line p-6 text-sm">
        Para cotizar primero hay que cargar un cliente.{" "}
        <Link href="/clientes/nuevo" className="font-semibold text-brand hover:underline">
          Crear cliente
        </Link>
      </p>
    );
  }

  return (
    <>
      {origen && (
        <p className="mb-4 rounded-btn bg-tint px-4 py-3 text-sm">
          Duplicando el presupuesto <strong>{origen.p.numero}</strong>. Los precios se recalcularon con el dólar y los
          parámetros de hoy.
        </p>
      )}
      {pedidoWeb && (
        <p className="mb-4 rounded-btn bg-tint px-4 py-3 text-sm">
          Presupuesto del <strong>pedido web #{pedidoWeb.id}</strong> de {pedidoWeb.nombre}
          {pedidoWeb.empresa ? ` (${pedidoWeb.empresa})` : ""}, tel. {pedidoWeb.telefono}.{" "}
          {clienteDelPedido ? (
            <strong>Ya es cliente: lo elegimos por el CUIT {pedidoWeb.cuit}.</strong>
          ) : coincidencia?.tipo === "cliente" ? (
            <strong>Hay {coincidencia.clientes.length} clientes con el CUIT {pedidoWeb.cuit}: elegí cuál.</strong>
          ) : coincidencia?.tipo === "ajeno" ? (
            <strong>
              El CUIT {pedidoWeb.cuit} es de un cliente de {coincidencia.vendedores.join(" y ")}: avisale antes de cotizar.
            </strong>
          ) : (
            "Elegí el cliente o dalo de alta."
          )}{" "}
          Los precios se recalcularon con el dólar y los parámetros de hoy; el visitante vio{" "}
          {new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(pedidoWeb.precio)} por{" "}
          {pedidoWeb.unidadVenta === "Kg" ? "kg" : "unidad"} (contado).
        </p>
      )}
      <EditorPresupuesto
        articulos={articulos}
        codigosUsados={codigosUsados}
        clientesConCompras={conCompras}
        clientes={filas.map((c) => ({ ...c, cuit: c.cuit ? formatearCuit(c.cuit) : null }))}
        contexto={aContextoPublico(ctx)}
        inicial={origen ? aInicialEditor(origen, false) : pedidoWeb ? inicialDesdePedidoWeb(pedidoWeb, clienteDelPedido?.id) : undefined}
        puedeCrearCliente={puedeCrearCliente}
      />
    </>
  );
}
