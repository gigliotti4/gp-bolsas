import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso } from "@/lib/auth";
import { formatearCuit } from "@/lib/cuit";
import type { OtTransporte } from "@/lib/ot/input";
import { cargarOrden } from "@/lib/ordenes";
import { REMITENTE_DEFECTO } from "@/lib/pdf/condiciones";
import { EtiquetaForm } from "./EtiquetaForm";

export default function EtiquetaPage({ params }: PageProps<"/ordenes/[id]/etiqueta">) {
  return (
    <AppShell active="/ordenes" title="Etiqueta de transporte" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ params }: { params: PageProps<"/ordenes/[id]/etiqueta">["params"] }) {
  await requerirPermiso("ordenes.ver");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const orden = await cargarOrden(n);
  if (!orden) notFound();
  const { o, cliente } = orden;

  // Si ya se cargo una vez se reusa; si no, se precarga con la empresa y el cliente.
  const inicial: OtTransporte = o.datos.transporte ?? {
    remitente: { ...REMITENTE_DEFECTO },
    destinatario: {
      nombre: cliente.razonSocial,
      dni: cliente.cuit ? formatearCuit(cliente.cuit) : (cliente.numeroDocumento ?? ""),
      direccion: cliente.direccion ?? cliente.direccionFiscal ?? "",
      localidad: [cliente.localidad ?? cliente.localidadFiscal, cliente.provincia ?? cliente.provinciaFiscal]
        .filter(Boolean)
        .join(", "),
      codigoPostal: cliente.codigoPostal ?? cliente.cpFiscal ?? "",
      telefono: cliente.telefono ?? cliente.telefono2 ?? "",
    },
    bultos: o.calculo.totalPaquetesGde > 0 ? String(Math.ceil(o.calculo.totalPaquetesGde)) : "",
    observaciones: "",
  };

  return (
    <div className="flex max-w-4xl flex-col gap-4">
      <p className="text-sm">
        OT{" "}
        <Link href={`/ordenes/${o.id}`} className="font-semibold text-brand hover:underline">
          {o.numero}
        </Link>{" "}
        · {cliente.razonSocial}. Se imprimen dos etiquetas iguales por hoja A4.
      </p>
      <EtiquetaForm ordenId={o.id} inicial={inicial} yaGuardada={o.datos.transporte !== undefined} />
    </div>
  );
}
