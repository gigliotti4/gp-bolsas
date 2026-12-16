import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import { hoyIso } from "@/lib/facturacion";
import {
  ESTADOS_PRESUPUESTO_CON_NV,
  PUNTO_VENTA_NOTA_VENTA,
  condicionVentaSugerida,
  domicilioCliente,
  formatearNumeroNotaVenta,
  renglonDesdeItem,
  renglonPolimero,
} from "@/lib/nota-venta";
import { notasDePresupuesto, polimeroYaEnNota, proximoNumeroNotaVenta, vendedorParaNota } from "@/lib/notas-venta";
import { presupuestoAlAlcance } from "@/lib/permisos";
import { cargarPresupuesto } from "@/lib/presupuestos";
import { codigosParaRenglones, numeroClienteTexto } from "@/lib/articulos-ipn";
import { contextoCodigos } from "@/lib/articulos";
import { db } from "@/db";
import { EditorNotaVenta } from "./EditorNotaVenta";

export default function NuevaNotaVentaPage({ params }: PageProps<"/presupuestos/[id]/nota-venta">) {
  return (
    <AppShell active="/notas-venta" title="Nueva nota de venta" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando presupuesto…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ params }: { params: PageProps<"/presupuestos/[id]/nota-venta">["params"] }) {
  const usuario = await requerirPermiso("presupuestos.editar");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const pres = await cargarPresupuesto(n);
  if (!pres || !presupuestoAlAlcance(usuario, pres.p.vendedorId)) notFound();
  const { p, cliente, items } = pres;

  if (!(ESTADOS_PRESUPUESTO_CON_NV as readonly string[]).includes(p.estado)) {
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        <p className="rounded-btn aviso-atencion px-4 py-3 text-sm">
          El presupuesto {p.numero} está rechazado: para emitir la nota de venta primero volvelo a enviado.
        </p>
        <Link href={`/presupuestos/${p.id}`} className="text-sm font-semibold text-brand hover:underline">
          ← Volver al presupuesto
        </Link>
      </div>
    );
  }

  const [proximo, previas, vendedor, codigos, polimeroCobrado] = await Promise.all([
    proximoNumeroNotaVenta(),
    notasDePresupuesto(p.id),
    vendedorParaNota(p.vendedorId, cliente.vendedorId),
    contextoCodigos(db, cliente),
    polimeroYaEnNota(p.id),
  ]);
  // Codigo de articulo de cada item: el del presupuesto o el siguiente diseño del cliente.
  const deItems = items.map(renglonDesdeItem);
  const asignados = codigosParaRenglones(
    codigos,
    deItems.map((r) => ({ codigo: r.codigo, conArticulo: true })),
  );
  const renglones = [
    ...deItems.map((r, i) => ({ ...r, codigo: asignados[i].codigo ?? "", articuloNuevo: asignados[i].nuevo })),
    // El polimero se cobra una sola vez: si otra nota ya lo trae, no se precarga.
    ...(pres.polimero > 0 && !polimeroCobrado ? [renglonPolimero(pres.polimero)] : []),
  ];
  const emitidas = previas.filter((x) => x.estado === "emitida");

  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <div>
        <h2 className="text-2xl">Nota de venta N° {formatearNumeroNotaVenta(PUNTO_VENTA_NOTA_VENTA, proximo)}</h2>
        <p className="mt-1 text-sm">
          Desde el{" "}
          <Link href={`/presupuestos/${p.id}`} className="font-semibold text-brand hover:underline">
            presupuesto {p.numero}
          </Link>
          {vendedor && <> · Vendedor: {vendedor}</>} · El número se confirma al emitir.
        </p>
      </div>

      {p.estado !== "aceptado" && (
        <p className="rounded-btn aviso-atencion px-4 py-3 text-sm">
          Al emitir la nota de venta el presupuesto queda <strong>aceptado</strong> (ya no se puede editar).
        </p>
      )}
      {emitidas.length > 0 && (
        <p className="rounded-btn aviso-atencion px-4 py-3 text-sm">
          Este presupuesto ya tiene{" "}
          {emitidas.map((x, i) => (
            <span key={x.id}>
              {i > 0 && ", "}
              <Link href={`/notas-venta/${x.id}`} className="font-semibold underline">
                NV {formatearNumeroNotaVenta(x.puntoVenta, x.numero)}
              </Link>
            </span>
          ))}
          . Emití otra solo si es un pedido aparte.
        </p>
      )}

      <section className="grid grid-cols-1 gap-4 rounded-btn border border-line p-4 sm:grid-cols-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Cliente</p>
          <p className="font-semibold text-strong">{cliente.razonSocial}</p>
          {cliente.cuit && <p className="text-sm">CUIT {formatearCuit(cliente.cuit)}</p>}
          {cliente.condicionIva && <p className="text-sm">{cliente.condicionIva}</p>}
        </div>
        <div className="text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Contacto</p>
          {domicilioCliente(cliente) && <p>{domicilioCliente(cliente)}</p>}
          {cliente.telefono && <p>Tel: {cliente.telefono}</p>}
          {cliente.email && <p>{cliente.email}</p>}
        </div>
        <div className="text-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Presupuesto</p>
          <p>
            {p.condicion} · {p.conFactura ? "con factura" : "sin factura"}
          </p>
          {!cliente.cuit && <p className="text-danger">El cliente no tiene CUIT cargado.</p>}
        </div>
      </section>

      <EditorNotaVenta
        presupuestoId={p.id}
        renglones={renglones}
        conFactura={p.conFactura}
        cliente={{
          direccion: cliente.direccion ?? "",
          localidad: cliente.localidad ?? "",
          codigoPostal: cliente.codigoPostal ?? "",
          provincia: cliente.provincia ?? "",
          telefono: cliente.telefono ?? "",
          cuit: cliente.cuit ? formatearCuit(cliente.cuit) : "",
          condicionIva: cliente.condicionIva ?? "",
          tipoDocumento: cliente.tipoDocumento ?? "DNI",
          numeroDocumento: cliente.numeroDocumento ?? "",
        }}
        numeroClienteNuevo={codigos.numeroNuevo ? numeroClienteTexto(codigos.numeroCliente) : null}
        condicionVenta={condicionVentaSugerida(p.condicion, cliente.condicionVenta)}
        hoy={hoyIso()}
      />
    </div>
  );
}
