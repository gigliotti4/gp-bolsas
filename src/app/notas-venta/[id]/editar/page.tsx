import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { comprobantes, presupuestoItems } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { formatearNumeroNotaVenta, renglonDesdeItem, type RenglonBorrador } from "@/lib/nota-venta";
import { cargarNotaVenta, sugerenciasDeNota } from "@/lib/notas-venta";
import { presupuestoAlAlcance } from "@/lib/permisos";
import { EditorNotaVenta } from "@/app/presupuestos/[id]/nota-venta/EditorNotaVenta";

export default function EditarNotaVentaPage({ params }: PageProps<"/notas-venta/[id]/editar">) {
  return (
    <AppShell active="/notas-venta" title="Modificar nota de venta" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando nota de venta…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

const cant = (n: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 }).format(n);

async function Contenido({ params }: { params: PageProps<"/notas-venta/[id]/editar">["params"] }) {
  const usuario = await requerirPermiso("presupuestos.editar");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const nv = await cargarNotaVenta(n);
  if (!nv || !presupuestoAlAlcance(usuario, nv.presupuesto.vendedorId)) notFound();
  const { nota, cliente, items } = nv;
  const numero = formatearNumeroNotaVenta(nota.puntoVenta, nota.numero);

  const [[factura], sugerencias, delPresupuesto] = await Promise.all([
    db.select({ id: comprobantes.id }).from(comprobantes).where(eq(comprobantes.presupuestoId, nota.presupuestoId)).limit(1),
    sugerenciasDeNota(items),
    db.select().from(presupuestoItems).where(eq(presupuestoItems.presupuestoId, nota.presupuestoId)).orderBy(asc(presupuestoItems.orden)),
  ]);
  const precioItem = new Map(delPresupuesto.map((it) => [it.id, renglonDesdeItem(it).precio]));
  const enLaNota = new Set(items.map((it) => it.presupuestoItemId));
  const renglones: RenglonBorrador[] = [
    ...items.map((it) => ({
      presupuestoItemId: it.presupuestoItemId,
      codigo: it.codigo ?? "",
      descripcion: it.descripcion,
      cantidad: it.cantidad,
      unidad: it.unidad,
      precio: it.precio,
      precioPresupuesto: it.presupuestoItemId !== null ? (precioItem.get(it.presupuestoItemId) ?? null) : null,
    })),
    // Los items que no estan en la nota se ofrecen destildados, por si hay que volver a sumarlos.
    ...delPresupuesto.filter((it) => !enLaNota.has(it.id)).map((it) => ({ ...renglonDesdeItem(it), incluir: false })),
  ];
  const motivo =
    nota.estado !== "emitida"
      ? "La nota de venta está anulada: no se puede modificar."
      : factura
        ? "El presupuesto ya tiene facturas registradas: el ajuste va por nota de crédito o débito."
        : null;
  if (motivo) {
    return (
      <div className="flex max-w-3xl flex-col gap-4">
        <p className="rounded-btn aviso-atencion px-4 py-3 text-sm">{motivo}</p>
        <Link href={`/notas-venta/${nota.id}`} className="text-sm font-semibold text-brand hover:underline">
          ← Volver a la nota de venta
        </Link>
      </div>
    );
  }

  const unidadCorta = (u: string) => (u === "Kg" ? "kg" : "u.");
  return (
    <div className="flex max-w-6xl flex-col gap-5">
      <div>
        <h2 className="text-2xl">Modificar nota de venta N° {numero}</h2>
        <p className="mt-1 text-sm">
          {cliente.razonSocial} · Presupuesto{" "}
          <Link href={`/presupuestos/${nv.presupuesto.id}`} className="font-semibold text-brand hover:underline">
            {nv.presupuesto.numero}
          </Link>{" "}
          · Se conserva el número. Ajustá las cantidades a lo que se entregó: el subtotal y el total se recalculan.
        </p>
      </div>
      <EditorNotaVenta
        presupuestoId={nv.presupuesto.id}
        renglones={renglones}
        condicionVenta={nota.condicionVenta}
        hoy={nota.fecha}
        conFactura={false}
        cliente={{
          direccion: "",
          localidad: "",
          codigoPostal: "",
          provincia: "",
          telefono: "",
          cuit: "",
          condicionIva: "",
          tipoDocumento: "",
          numeroDocumento: "",
        }}
        edicion={{
          notaId: nota.id,
          condicionEntrega: nota.condicionEntrega,
          observaciones: nota.observaciones ?? "",
          sugerencias: Object.fromEntries(
            [...sugerencias].map(([itemId, s]) => {
              const unidad = items.find((it) => it.presupuestoItemId === itemId)?.unidad ?? "Unid";
              const que = s.origen === "remitido" ? "Remitido" : "Producido";
              return [itemId, { cantidad: s.cantidad, texto: `${que} en OT ${s.ot}: ${cant(s.cantidad)} ${unidadCorta(unidad)}` }];
            }),
          ),
        }}
      />
    </div>
  );
}
