import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { vendedores } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { ClienteForm } from "../ClienteForm";

export default function NuevoClientePage() {
  return (
    <AppShell active="/clientes" title="Nuevo cliente" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </AppShell>
  );
}

async function Contenido() {
  await requerirPermiso("clientes.editar");
  const vs = await db
    .select({ id: vendedores.id, nombre: vendedores.nombre, activo: vendedores.activo })
    .from(vendedores)
    .orderBy(asc(vendedores.nombre));
  return <ClienteForm vendedores={vs} />;
}
