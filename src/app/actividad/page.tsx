import Link from "next/link";
import { Suspense } from "react";
import { asc } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { DetalleCambios, LinkEntidad, formatoFechaHora } from "@/components/Historial";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { requerirPermiso } from "@/lib/auth";
import { ENTIDADES_HISTORIAL, ETIQUETA_ACCION_HISTORIAL, type EntidadHistorial } from "@/lib/historial";
import { POR_PAGINA_ACTIVIDAD, actividad } from "@/lib/historial-datos";
import { FiltrosActividad } from "./FiltrosActividad";

export default function ActividadPage({ searchParams }: PageProps<"/actividad">) {
  return (
    <AppShell active="/actividad" title="Actividad">
      <Suspense fallback={<p className="text-sm">Cargando actividad…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

const fechaValida = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");

async function Lista({ searchParams }: { searchParams: PageProps<"/actividad">["searchParams"] }) {
  await requerirPermiso("actividad");
  const sp = await searchParams;
  const usuario = typeof sp.usuario === "string" && /^\d+$/.test(sp.usuario) ? sp.usuario : "";
  const entidad =
    typeof sp.entidad === "string" && (ENTIDADES_HISTORIAL as readonly string[]).includes(sp.entidad) ? (sp.entidad as EntidadHistorial) : "";
  const desde = fechaValida(sp.desde);
  const hasta = fechaValida(sp.hasta);
  const pagina = typeof sp.pagina === "string" && /^\d+$/.test(sp.pagina) ? Math.max(1, Number(sp.pagina)) : 1;

  const [lista, todos] = await Promise.all([
    actividad({ usuarioId: usuario ? Number(usuario) : undefined, entidad: entidad || undefined, desde, hasta, pagina }),
    db.select({ id: usuarios.id, nombre: usuarios.nombre }).from(usuarios).orderBy(asc(usuarios.nombre)),
  ]);
  const paginas = Math.max(1, Math.ceil(lista.total / POR_PAGINA_ACTIVIDAD));
  const enlace = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries({ usuario, entidad, desde, hasta })) if (v) u.set(k, v);
    if (p > 1) u.set("pagina", String(p));
    const t = u.toString();
    return t ? `/actividad?${t}` : "/actividad";
  };

  return (
    <>
      <p className="mb-4 text-sm text-foreground/70">
        Todo lo que se hizo con presupuestos y órdenes de trabajo: quién creó, editó (con el detalle de qué cambió), cambió el estado,
        facturó o trabajó cada etapa. Se registra desde el 16/12/2026; lo anterior no tiene historial.
      </p>
      <FiltrosActividad key={`${usuario}|${entidad}|${desde}|${hasta}`} usuario={usuario} entidad={entidad} desde={desde} hasta={hasta} usuarios={todos} />

      {lista.filas.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">No hay movimientos con esos filtros.</p>
      ) : (
        <div className="overflow-x-auto rounded-btn border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Documento</th>
                <th className="px-4 py-3">Acción</th>
                <th className="px-4 py-3">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {lista.filas.map((f) => (
                <tr key={f.id} className="border-t border-line align-top">
                  <td className="whitespace-nowrap px-4 py-3 text-xs">{formatoFechaHora(f.creadoEn)}</td>
                  <td className="px-4 py-3 font-semibold text-strong">{f.usuario}</td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <LinkEntidad entidad={f.entidad} id={f.entidadId} numero={f.numero} />
                  </td>
                  <td className="px-4 py-3 text-xs">{ETIQUETA_ACCION_HISTORIAL[f.accion]}</td>
                  <td className="px-4 py-3">
                    {f.resumen}
                    {f.cambios && f.cambios.length > 0 && <DetalleCambios cambios={f.cambios} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {paginas > 1 && (
        <nav className="mt-4 flex items-center gap-4 text-sm" aria-label="Páginas">
          {pagina > 1 && (
            <Link href={enlace(pagina - 1)} className="font-semibold text-brand hover:underline">
              ← Más nuevos
            </Link>
          )}
          <span>
            Página {pagina} de {paginas} · {lista.total} movimientos
          </span>
          {pagina < paginas && (
            <Link href={enlace(pagina + 1)} className="font-semibold text-brand hover:underline">
              Más viejos →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
