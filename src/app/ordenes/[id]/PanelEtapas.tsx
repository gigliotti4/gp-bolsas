import { CircleCheck } from "lucide-react";
import type { OtBobina, OtEtapa } from "@/db/schema";
import type { EstadoOt } from "@/lib/ot/opciones";
import type { OtCalculo } from "@/lib/ot/calculo";
import type { OtDatos } from "@/lib/ot/input";
import { cargaPorBobinas } from "@/lib/ot/bobinas";
import {
  accionesDisponibles,
  accionesSegunOt,
  estaHabilitada,
  HORAS_TRAMO_LARGO,
  tiempoEstimadoMin,
  tramoLargo,
} from "@/lib/ot/etapas";
import { formatearMinutos } from "@/lib/ot/formato";
import { extrusionDeTercero, maquinasDelSector, maquinaSugerida, operariosDelSector, type MaquinaMinima, type OperarioMinimo } from "@/lib/maquinas";
import type { TramoConNombres } from "@/lib/tramos-datos";
import {
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_SECTOR,
  ETIQUETA_UNIDAD,
} from "@/lib/ot/opciones";
import { AccionesEtapa } from "@/components/produccion/AccionesEtapa";
import { resolverProblema } from "@/app/produccion/actions";
import { Cronometro } from "@/app/produccion/Cronometro";
import { AsignarMaquina } from "./AsignarMaquina";

const fechaHora = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});
const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

const CLASE_ESTADO: Record<OtEtapa["estado"], string> = {
  pendiente: "bg-tint text-foreground",
  en_curso: "bg-brand text-white",
  pausada: "aviso-atencion",
  terminada: "bg-tint text-brand",
};

/** Avance de la OT por etapa: estado, tiempos, producido, problema y, si puede supervisar, las acciones. */
export function PanelEtapas({
  etapas,
  datos,
  bobinas,
  calculo,
  estadoOt,
  ahora,
  soloLectura = false,
  puedeResolver = false,
  puedeAsignar = false,
  maquinas = [],
  maquinaOt = null,
  operarios = [],
  tramos = [],
}: {
  etapas: OtEtapa[];
  datos: OtDatos;
  /** Todas las de la OT: en extrusion e impresion lo producido sale de ellas (`cargaPorBobinas`). */
  bobinas: OtBobina[];
  calculo: OtCalculo;
  /** Estado de la OT: en una cancelada o pendiente no hay acciones; en una terminada, solo reabrir. */
  estadoOt: EstadoOt;
  /** Sin permiso de supervisar la produccion (ordenes.editar + produccion.tablet) no se muestran acciones. */
  soloLectura?: boolean;
  /** Puede dar por resuelto un problema (ordenes.editar). */
  puedeResolver?: boolean;
  /** Puede asignar la maquina de las etapas que no arrancaron (ordenes.editar o produccion.control). */
  puedeAsignar?: boolean;
  /** Hora de la consulta, para avisar de un tramo en curso demasiado largo. */
  ahora: Date;
  /** Todas las maquinas: nombre de la de cada etapa y, al iniciar, las del sector. */
  maquinas?: MaquinaMinima[];
  /** Extrusora que pide la OT (para proponerla al iniciar). */
  maquinaOt?: string | null;
  /** Todo el personal: al arrancar y en el cambio de turno se elige del sector. */
  operarios?: OperarioMinimo[];
  /** Tramos de la OT: quien trabaja ahora y a quien proponer al reanudar. */
  tramos?: TramoConNombres[];
}) {
  return (
    <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
      {etapas.map((e) => {
        const habilitada = estaHabilitada(e, etapas);
        const acciones = soloLectura
          ? []
          : accionesSegunOt(estadoOt, accionesDisponibles(e, { habilitada, esAdmin: true }));
        const estimado = tiempoEstimadoMin(e.sector, calculo);
        const ultimo = tramos.filter((t) => t.etapaId === e.id).at(-1);
        return (
          <article
            key={e.id}
            className={`flex flex-col gap-3 rounded-btn border p-4 ${e.problema ? "border-danger" : "border-line"}`}
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="text-lg">
                {e.orden}. {ETIQUETA_SECTOR[e.sector]}
              </h3>
              <span
                className={`rounded-btn px-2 py-1 text-xs font-semibold ${CLASE_ESTADO[e.estado]}`}
              >
                {ETIQUETA_ESTADO_ETAPA[e.estado]}
              </span>
            </div>

            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
              <dt className="text-foreground/70">{e.estado === "pendiente" ? "Máquina asignada" : "Máquina"}</dt>
              <dd className="text-right font-semibold text-strong">
                {e.maquinaId
                  ? (maquinas.find((m) => m.id === e.maquinaId)?.nombre ?? "—")
                  : e.estado !== "pendiente" && e.sector === "extrusion" && extrusionDeTercero(maquinaOt)
                    ? "Fuera de planta"
                    : "—"}
              </dd>
              {ultimo && ultimo.fin === null && ultimo.operario && (
                <>
                  <dt className="text-foreground/70">Trabajando</dt>
                  <dd className="text-right font-semibold text-strong">{ultimo.operario}</dd>
                </>
              )}
              <dt className="text-foreground/70">Iniciada</dt>
              <dd className="text-right font-semibold text-strong">
                {e.iniciadaEn ? fechaHora.format(e.iniciadaEn) : "—"}
              </dd>
              <dt className="text-foreground/70">Terminada</dt>
              <dd className="text-right font-semibold text-strong">
                {e.terminadaEn ? fechaHora.format(e.terminadaEn) : "—"}
              </dd>
              <dt className="text-foreground/70">Tiempo real / estimado</dt>
              <dd className="text-right font-semibold text-strong">
                <Cronometro
                  minutosBase={e.minutosTrabajados}
                  desde={
                    e.estado === "en_curso" && e.ultimoInicioEn
                      ? e.ultimoInicioEn.toISOString()
                      : null
                  }
                />{" "}
                / {formatearMinutos(estimado)}
              </dd>
              <dt className="text-foreground/70">Producido</dt>
              <dd className="text-right font-semibold text-strong">
                {e.producido !== null && e.unidadProducido
                  ? `${n1.format(e.producido)} ${ETIQUETA_UNIDAD[e.unidadProducido]}`
                  : "—"}
              </dd>
              <dt className="text-foreground/70">Scrap</dt>
              <dd className="text-right font-semibold text-strong">
                {e.merma !== null ? `${n1.format(e.merma)} kg` : "—"}
              </dd>
            </dl>

            {e.observaciones && (
              <p className="whitespace-pre-line rounded-btn bg-tint p-2 text-xs">
                {e.observaciones}
              </p>
            )}

            {e.problema && (
              <div className="flex flex-col gap-2 rounded-btn aviso-error p-3 text-sm">
                <p className="font-semibold">Problema avisado por el sector</p>
                <p className="whitespace-pre-line">{e.problemaNota}</p>
                {puedeResolver && (
                  <form action={resolverProblema}>
                    <input type="hidden" name="etapaId" value={e.id} />
                    <button
                      type="submit"
                      className="btn btn-secondary py-1 text-sm"
                    >
                      <CircleCheck size={16} aria-hidden="true" /> Marcar
                      resuelto
                    </button>
                  </form>
                )}
              </div>
            )}

            {tramoLargo(e, ahora) && (
              <p className="rounded-btn aviso-atencion p-2 text-xs">
                Lleva más de {HORAS_TRAMO_LARGO} h en curso sin pausar: revisá si quedó abierta. El tiempo real puede estar inflado.
              </p>
            )}

            {puedeAsignar && estadoOt === "en_produccion" && e.estado === "pendiente" && (
              <AsignarMaquina
                etapaId={e.id}
                maquinaId={e.maquinaId}
                maquinas={maquinasDelSector(maquinas, e.sector).map((m) => ({ id: m.id, nombre: m.nombre }))}
              />
            )}

            {!habilitada && e.estado === "pendiente" && (
              <p className="text-xs text-foreground/70">
                Espera a que termine la etapa anterior.
              </p>
            )}

            {acciones.length > 0 && (
              <AccionesEtapa
                etapaId={e.id}
                sector={e.sector}
                acciones={acciones}
                acumulado={{
                  producido: e.producido,
                  unidad: e.unidadProducido,
                  merma: e.merma,
                }}
                maquinas={maquinasDelSector(maquinas, e.sector).map((m) => ({ id: m.id, nombre: m.nombre }))}
                maquinaSugerida={e.maquinaId ?? maquinaSugerida(maquinas, e.sector, maquinaOt)}
                operarios={operariosDelSector(operarios, e.sector).map((x) => ({ id: x.id, nombre: x.nombre }))}
                operarioSugerido={ultimo?.operarioId ?? null}
                porBobinas={
                  cargaPorBobinas({
                    datos,
                    bobinas,
                    sector: e.sector,
                    tramoAbiertoId: ultimo && ultimo.fin === null ? ultimo.id : null,
                    unidadEtapa: e.unidadProducido,
                  }) ?? undefined
                }
              />
            )}
          </article>
        );
      })}
    </section>
  );
}
