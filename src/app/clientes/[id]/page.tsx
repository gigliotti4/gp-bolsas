import { notFound } from "next/navigation";
import { Suspense } from "react";
import { asc, eq } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, vendedores } from "@/db/schema";
import { getUsuarioActual } from "@/lib/auth";
import { ClienteForm } from "../ClienteForm";

export default function EditarClientePage({ params }: PageProps<"/clientes/[id]">) {
  return (
    <AppShell active="/clientes" title="Editar cliente" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ params }: { params: PageProps<"/clientes/[id]">["params"] }) {
  await getUsuarioActual();
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();
  const [cliente] = await db.select().from(clientes).where(eq(clientes.id, n)).limit(1);
  if (!cliente) notFound();
  const vs = await db
    .select({ id: vendedores.id, nombre: vendedores.nombre, activo: vendedores.activo })
    .from(vendedores)
    .orderBy(asc(vendedores.nombre));
  return <ClienteForm cliente={cliente} vendedores={vs} />;
}
