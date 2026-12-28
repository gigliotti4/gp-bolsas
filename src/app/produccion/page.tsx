import Link from "next/link";
import { Suspense } from "react";
import { TriangleAlert } from "lucide-react";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { sectorParaProduccion } from "@/lib/ot/etapas";
import { datoClaveSector } from "@/lib/ot/ficha-sector";
import { fechaCorta, fechaIso } from "@/lib/ot/formato";
import { ETIQUETA_ESTADO_ETAPA, ETIQUETA_SECTOR, SECTORES } from "@/lib/ot/opciones";
import { colaSector, type TareaCola } from "@/lib/produccion";
import { agruparPorMaquina } from "@/lib/maquinas";

export default function ProduccionPage({ searchParams }: PageProps<"/produccion">) {
  return (
    <Suspense fallback={<p className="text-lg">Cargando tareas…</p>}>
      <Cola searchParams={searchParams} />
    </Suspense>
  );
}

function Tarjeta({ t, hoy }: { t: TareaCola; hoy: string }) {
  const vencida = t.orden.fechaEntrega < hoy;
  const enCurso = t.etapa.estado === "en_curso";
  return (
    <Link
      href={`/produccion/${t.etapa.id}`}
      className={`flex min-h-[7rem] flex-col gap-1 rounded-btn border-2 p-4 transition-colors hover:bg-tint ${
        enCurso ? "border-brand" : t.etapa.problema ? "border-danger" : "border-line"
      } ${t.habilitada ? "" : "opacity-60"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xl font-bold text-strong">
          OT {t.orden.numero}
          {t.orden.datos.prioridad === "Urgente" && (
            <span className="ml-2 rounded-btn aviso-error px-2 py-0.5 align-middle text-sm font-bold uppercase">Urgente</span>
          )}
        </span>
        <span className={`rounded-btn px-2 py-1 text-sm font-semibold ${enCurso ? "bg-brand text-white" : "bg-tint"}`}>
          {t.etapa.problema && <TriangleAlert size={16} className="mr-1 inline-block align-[-3px] text-danger" aria-hidden="true" />}
          {ETIQUETA_ESTADO_ETAPA[t.etapa.estado]}
        </span>
      </div>
      <p className="text-lg font-semibold text-strong">{t.cliente}</p>
      <p className="text-base">{t.orden.trabajo}</p>
      {t.maquina && (
        <p className="text-base font-semibold text-strong">
          {t.etapa.estado === "pendiente" ? `Máquina: ${t.maquina}` : t.maquina}
          {t.operario && ` · ${t.operario}`}
        </p>
      )}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-base">
        <span className="font-semibold text-brand">{datoClaveSector(t.orden.datos, t.orden.calculo, t.etapa.sector)}</span>
        <span className={vencida ? "font-semibold text-danger" : ""}>Entrega {fechaCorta(t.orden.fechaEntrega)}</span>
      </div>
      {!t.habilitada && <p className="text-sm">Esperando la etapa anterior.</p>}
    </Link>
  );
}

function Seccion({ titulo, tareas, hoy, vacio }: { titulo: string; tareas: TareaCola[]; hoy: string; vacio: string }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold uppercase tracking-wide text-foreground/70">
        {titulo} <span className="text-base font-normal normal-case">({tareas.length})</span>
      </h2>
      {tareas.length === 0 ? (
        <p className="rounded-btn border border-line p-4 text-base">{vacio}</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {tareas.map((t) => (
            <Tarjeta key={t.etapa.id} t={t} hoy={hoy} />
          ))}
        </div>
      )}
    </section>
  );
}

function ElegirSector() {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-4">
      <h2 className="text-2xl">¿Qué tablet querés ver?</h2>
      {SECTORES.map((s) => (
        <Link key={s} href={`/produccion?sector=${s}`} className="btn btn-xl btn-secondary">
          {ETIQUETA_SECTOR[s]}
        </Link>
      ))}
    </div>
  );
}

async function Cola({ searchParams }: { searchParams: PageProps<"/produccion">["searchParams"] }) {
  const u = await requerirPermiso("produccion.tablet");
  // Quien edita las OT supervisa la produccion: elige sector y fuerza acciones.
  const supervisa = tienePermiso(u, "ordenes.editar");
  const sp = await searchParams;
  const sector = sectorParaProduccion({ sector: u.sector, supervisa }, typeof sp.sector === "string" ? sp.sector : undefined);

  if (!sector) {
    if (supervisa) return <ElegirSector />;
    return (
      <p className="rounded-btn aviso-atencion p-4 text-lg">
        Este usuario no tiene un sector asignado. Pedile al administrador que lo configure en Usuarios.
      </p>
    );
  }

  const tareas = await colaSector(sector);
  const hoy = fechaIso(new Date());
  const enCurso = tareas.filter((t) => t.etapa.estado === "en_curso" || t.etapa.estado === "pausada");
  const paraHacer = tareas.filter((t) => t.etapa.estado === "pendiente" && t.habilitada);
  const proximas = tareas.filter((t) => t.etapa.estado === "pendiente" && !t.habilitada);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">{ETIQUETA_SECTOR[sector]}</h1>
        {supervisa && !u.sector && (
          <nav className="flex gap-2">
            {SECTORES.filter((s) => s !== sector).map((s) => (
              <Link key={s} href={`/produccion?sector=${s}`} className="btn btn-secondary py-1 text-sm">
                {ETIQUETA_SECTOR[s]}
              </Link>
            ))}
          </nav>
        )}
      </div>
      <Seccion titulo="En curso" tareas={enCurso} hoy={hoy} vacio="No hay ninguna tarea en curso." />
      {paraHacer.some((t) => t.maquina) ? (
        agruparPorMaquina(paraHacer).map((g) => (
          <Seccion key={g.maquina} titulo={`Para hacer · ${g.maquina}`} tareas={g.tareas} hoy={hoy} vacio="" />
        ))
      ) : (
        <Seccion titulo="Para hacer" tareas={paraHacer} hoy={hoy} vacio="No hay tareas esperando. Buen momento para un mate." />
      )}
      {proximas.length > 0 && <Seccion titulo="Próximas" tareas={proximas} hoy={hoy} vacio="" />}
    </div>
  );
}
