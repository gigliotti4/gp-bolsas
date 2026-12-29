import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso } from "@/lib/auth";
import { ordenesVencidas, type OtVencida } from "@/lib/conciliar-datos";
import { diasVencida } from "@/lib/ot/conciliar";
import { resumenAvance } from "@/lib/ot/etapas";
import { fechaCorta, fechaIso } from "@/lib/ot/formato";
import { ETIQUETA_ESTADO_OT, ETIQUETA_SECTOR } from "@/lib/ot/opciones";
import { FormConciliar } from "./FormConciliar";

export default function ConciliarPage() {
  return (
    <AppShell active="/tablero" title="OT vencidas para revisar">
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </AppShell>
  );
}

async function Contenido() {
  await requerirPermiso("ordenes.editar");
  await connection();
  const hoy = fechaIso(new Date());
  const ots = await ordenesVencidas(hoy);
  const sinRevisar = ots.filter((o) => !o.revision);
  const revisadas = ots.filter((o) => o.revision);
  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <p className="max-w-3xl text-sm">
        Son las OT abiertas con la entrega vencida. Mirá cada una y decidí: si sigue vigente, si ya se hizo o si no va más. Nada se cierra solo, y lo que
        decidas queda en el historial de la OT con tu nombre. Con la sincronización de Asana prendida, si allá sigue en un sector queda un aviso.
      </p>
      {ots.length === 0 && <p className="rounded-btn border border-line p-4 text-sm">No hay OT vencidas abiertas.</p>}
      {sinRevisar.length > 0 && <Lista titulo="Sin revisar" ots={sinRevisar} hoy={hoy} />}
      {revisadas.length > 0 && <Lista titulo="Ya revisadas: siguen vigentes y vencidas" ots={revisadas} hoy={hoy} />}
    </div>
  );
}

function Lista({ titulo, ots, hoy }: { titulo: string; ots: OtVencida[]; hoy: string }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-lg">
        {titulo} <span className="text-base font-normal">({ots.length})</span>
      </h2>
      <ul className="divide-y divide-line rounded-btn border border-line">
        {ots.map((o) => {
          const dias = diasVencida(o.fechaEntrega, hoy);
          return (
            <li key={o.id} className="grid gap-3 p-4 text-sm lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_20rem]">
              <div className="min-w-0">
                <p>
                  <Link href={`/ordenes/${o.id}`} className="font-semibold text-brand hover:underline">
                    OT {o.numero}
                  </Link>{" "}
                  <span className="font-semibold text-strong">{o.cliente}</span>
                </p>
                <p className="text-xs">{o.trabajo}</p>
                <p className="mt-1 text-xs font-semibold text-danger">
                  Entrega {fechaCorta(o.fechaEntrega)} · {dias === 1 ? "1 día" : `${dias} días`} de atraso
                </p>
              </div>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] content-start gap-x-3 gap-y-1 text-xs">
                <dt className="text-foreground/70">En el sistema</dt>
                <dd>{o.etapas.length > 0 ? resumenAvance(o.etapas) : ETIQUETA_ESTADO_OT[o.estado]}</dd>
                <dt className="text-foreground/70">Última actividad</dt>
                <dd>{o.ultimaActividad ? fechaCorta(fechaIso(o.ultimaActividad)) : `Ninguna desde que se cargó (${fechaCorta(fechaIso(o.creadoEn))})`}</dd>
                <dt className="text-foreground/70">Remitos</dt>
                <dd>{o.remitos.length > 0 ? o.remitos.map((r) => `${r.numero} (${fechaCorta(r.fecha)})`).join(", ") : "Ninguno cargado"}</dd>
                <dt className="text-foreground/70">En Asana</dt>
                <dd>
                  {o.asana ? o.asana.ubicacion : "Sin tarea vinculada"}
                  {o.asana?.mensaje && <span className="block">{o.asana.mensaje}</span>}
                </dd>
                {o.revision && (
                  <>
                    <dt className="text-foreground/70">Revisada</dt>
                    <dd>
                      {fechaCorta(fechaIso(o.revision.en))}
                      {o.revision.usuario && ` por ${o.revision.usuario}`}
                    </dd>
                  </>
                )}
              </dl>
              <FormConciliar
                key={o.revision?.en.getTime() ?? 0}
                id={o.id}
                numero={o.numero}
                sinTerminar={o.etapas.filter((e) => e.estado !== "terminada").map((e) => ETIQUETA_SECTOR[e.sector])}
              />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
