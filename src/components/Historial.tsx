import Link from "next/link";
import { ETIQUETA_ENTIDAD_HISTORIAL, type CambioHistorial, type EntidadHistorial } from "@/lib/historial";
import type { EntradaHistorial } from "@/lib/historial-datos";

const fechaHora = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

export function formatoFechaHora(d: Date): string {
  return fechaHora.format(d);
}

/** Tabla campo / antes / despues de una edicion, plegada para no ocupar lugar. */
export function DetalleCambios({ cambios }: { cambios: CambioHistorial[] }) {
  return (
    <details className="mt-1">
      <summary className="cursor-pointer text-xs font-semibold text-brand">Ver qué cambió</summary>
      <table className="mt-1 w-full text-left text-xs">
        <thead className="text-foreground/70">
          <tr>
            <th className="py-1 pr-3 font-semibold">Campo</th>
            <th className="py-1 pr-3 font-semibold">Antes</th>
            <th className="py-1 font-semibold">Después</th>
          </tr>
        </thead>
        <tbody>
          {cambios.map((c, i) => (
            <tr key={i} className="border-t border-line align-top">
              <td className="py-1 pr-3">{c.campo}</td>
              <td className="py-1 pr-3 text-danger line-through decoration-1">{c.antes}</td>
              <td className="py-1 font-semibold text-strong">{c.despues}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

/** Historial de un presupuesto o una OT, para la pagina de detalle. */
export function Historial({ entradas, nota }: { entradas: EntradaHistorial[]; nota?: string }) {
  return (
    <section className="rounded-btn border border-line p-4 text-sm">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground/70">Historial ({entradas.length})</p>
      {nota && <p className="mb-2 text-xs text-foreground/70">{nota}</p>}
      {entradas.length === 0 ? (
        <p className="text-foreground/70">Sin movimientos registrados todavía.</p>
      ) : (
        <ul className="divide-y divide-line">
          {entradas.map((e) => (
            <li key={e.id} className="py-2">
              <p>
                <span className="text-xs text-foreground/70">{formatoFechaHora(e.creadoEn)}</span>{" "}
                <span className="font-semibold text-strong">{e.usuario}</span> · {e.resumen}
              </p>
              {e.cambios && e.cambios.length > 0 && <DetalleCambios cambios={e.cambios} />}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Link al presupuesto o a la OT de una fila de actividad. */
export function LinkEntidad({ entidad, id, numero }: { entidad: EntidadHistorial; id: number; numero: string | null }) {
  const texto = `${ETIQUETA_ENTIDAD_HISTORIAL[entidad]} ${numero ?? `#${id} (borrado)`}`;
  if (numero === null) return <span>{texto}</span>;
  return (
    <Link href={entidad === "presupuesto" ? `/presupuestos/${id}` : `/ordenes/${id}`} className="font-semibold text-brand hover:underline">
      {texto}
    </Link>
  );
}
