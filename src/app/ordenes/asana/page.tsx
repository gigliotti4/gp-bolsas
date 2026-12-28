import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { estadoAsana } from "@/lib/asana/estado-datos";
import { BotonSincronizar } from "./BotonSincronizar";

const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

export default function AsanaPage() {
  return (
    <AppShell active="/tablero" title="Sincronización con Asana">
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </AppShell>
  );
}

async function Contenido() {
  const usuario = await requerirPermiso("ordenes.ver");
  await connection();
  const e = await estadoAsana();
  return (
    <div className="flex max-w-4xl flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-btn border border-line p-4">
        <p className="text-sm">
          Cada 5 minutos el sistema copia de Asana las tareas de Extrusión, Impresión, Confección y Administración: una tarea nueva crea su OT (con el PDF y el boceto), y
          mientras la OT no arrancó en la tablet se copian sus cambios y se mueve como en Asana. Cuando ya arrancó, lo que cambia en Asana no pisa la producción: queda acá
          como aviso y en el historial de la OT. El sistema nunca escribe en Asana.
        </p>
        <p className="text-sm">
          {e.activa ? "Sincronización automática prendida." : <span className="aviso-atencion">La sincronización automática está apagada en este servidor.</span>}{" "}
          {e.corridaEn ? (
            <>
              Última vuelta: {fecha.format(e.corridaEn)} · {e.ok ? e.resumen : <span className="text-danger">{e.resumen}</span>}
            </>
          ) : (
            "Todavía no corrió."
          )}{" "}
          · {e.vinculadas} OT vinculadas a Asana.
        </p>
        {tienePermiso(usuario, "ordenes.editar") && <BotonSincronizar />}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-foreground/70">Avisos y errores</h2>
        {e.avisos.length === 0 ? (
          <p className="text-sm text-foreground/70">Sin avisos.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-btn border border-line">
            {e.avisos.map((a) => (
              <li key={a.gid} className="flex flex-col gap-1 p-3 text-sm">
                <p className="font-semibold text-strong">
                  {a.ordenId && a.numero ? (
                    <Link href={`/ordenes/${a.ordenId}`} className="hover:text-brand hover:underline">
                      OT {a.numero}
                    </Link>
                  ) : (
                    "Sin OT"
                  )}{" "}
                  · <span className="font-normal text-foreground/70">{a.nombre.slice(0, 90)}</span>
                </p>
                <p className={a.estado === "error" ? "text-danger" : ""}>
                  {a.estado === "error" ? "Error: " : ""}
                  {a.mensaje}
                </p>
                <p className="text-xs text-foreground/60">{fecha.format(a.cuando)}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
