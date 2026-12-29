import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { BotonIcono } from "@/components/BotonIcono";
import { ListaTramos } from "@/components/produccion/ListaTramos";
import { requerirPermiso } from "@/lib/auth";
import { listarMaquinas } from "@/lib/maquinas-datos";
import { cierreDelDia, textoCierre } from "@/lib/calendario";
import { planDeControl } from "@/lib/calendario-datos";
import { fechaCorta, fechaIso } from "@/lib/ot/formato";
import { SECTORES } from "@/lib/ot/opciones";
import {
  avanceMeta,
  claveDe,
  esFechaIso,
  ETIQUETA_PERIODO,
  inicioDelDia,
  PERIODOS,
  rangoDe,
  rangoMedido,
  resumirTablero,
  type Periodo,
} from "@/lib/tablero";
import { paradasEntre } from "@/lib/tablero-datos";
import { tramosEntre } from "@/lib/tramos-datos";
import { ColumnasExtrusion, Indicadores, MetaExtrusion, TablaDetalle, TablaMaquinas, TablaParadas, TablaPersonas } from "./Bloques";

export default function ControlPage({ searchParams }: PageProps<"/control">) {
  return (
    <AppShell active="/control" title="Control de producción" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando el tablero…</p>}>
        <Tablero searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

const urlDe = (periodo: Periodo, fecha: string) => `/control?periodo=${periodo}&fecha=${fecha}`;

async function Tablero({ searchParams }: { searchParams: PageProps<"/control">["searchParams"] }) {
  await requerirPermiso("produccion.control");
  const sp = await searchParams;
  const ahora = new Date();
  const hoy = fechaIso(ahora);
  const periodo: Periodo = (PERIODOS as readonly unknown[]).includes(sp.periodo) ? (sp.periodo as Periodo) : "mes";
  const fecha = esFechaIso(sp.fecha) ? sp.fecha : hoy;
  const rango = rangoDe(periodo, fecha);
  const desde = inicioDelDia(rango.desde);
  const hasta = inicioDelDia(rango.hasta);

  const [maquinas, tramos, paradas, plan] = await Promise.all([
    listarMaquinas(),
    tramosEntre(desde, hasta),
    paradasEntre(desde, hasta, ahora),
    planDeControl(),
  ]);
  // Se suma y se compara solo desde el inicio de la medicion; los titulos y los renglones siguen siendo los del periodo.
  const medido = rangoMedido(rango, plan.medicionDesde);
  const sinMedir = medido.desde === medido.hasta;
  const resumen = resumirTablero(tramos, paradas, medido, ahora, plan.cierres);
  const avance = avanceMeta(medido, resumen.extrusionPlanta, ahora, plan);
  const cierreHoy = periodo === "dia" ? cierreDelDia(plan.cierres, fecha) : null;
  const nombres = new Map(tramos.flatMap((t) => (t.operarioId !== null && t.operario ? [[t.operarioId, t.operario] as const] : [])));
  const enCurso = rango.desde <= hoy && hoy < rango.hasta;
  const terceros = resumen.porMaquina.get(claveDe("extrusion", null))?.producido.kg ?? 0;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <nav aria-label="Período" className="flex overflow-hidden rounded-btn border border-line">
          {PERIODOS.map((p) => (
            <Link
              key={p}
              href={urlDe(p, fecha)}
              aria-current={p === periodo ? "page" : undefined}
              className={`px-3 py-1.5 text-sm font-semibold ${p === periodo ? "bg-brand text-white" : "hover:bg-tint hover:text-brand"}`}
            >
              {ETIQUETA_PERIODO[p]}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <BotonIcono icono={ChevronLeft} titulo="Período anterior" href={urlDe(periodo, rango.anterior)} />
          <h2 className="text-xl font-semibold text-strong">{rango.titulo}</h2>
          <BotonIcono icono={ChevronRight} titulo="Período siguiente" href={urlDe(periodo, rango.siguiente)} />
        </div>
        {!enCurso && (
          <Link href={urlDe(periodo, hoy)} className="text-sm font-semibold text-brand hover:underline">
            Volver a hoy
          </Link>
        )}
        <form action="/control" className="flex items-center gap-2">
          <input type="hidden" name="periodo" value={periodo} />
          <label htmlFor="fecha-tablero" className="whitespace-nowrap text-sm">
            Ir a
          </label>
          <input id="fecha-tablero" type="date" name="fecha" defaultValue={fecha} className="input w-auto py-1" />
          <button type="submit" className="btn btn-secondary py-1">
            Ver
          </button>
        </form>
      </div>

      <p className="max-w-3xl text-sm">
        Sale de lo que cargan los operarios en la tablet: cada arranque, parada, cambio de turno y fin de etapa. Lo producido
        en un tramo que cruza la medianoche se reparte entre los dos días según las horas. Las horas disponibles son las de
        cada máquina en los días hábiles ya pasados (hoy, las transcurridas); los feriados y el
        mantenimiento cargados en{" "}
        <Link href="/maquinas#calendario" className="font-semibold text-brand hover:underline">
          el calendario de la planta
        </Link>{" "}
        se descuentan.
      </p>

      {plan.medicionDesde && medido !== rango && (
        <p role="status" className="max-w-3xl rounded-btn bg-tint px-3 py-2 text-sm text-strong">
          {sinMedir
            ? `Este período es anterior al inicio de la medición (${fechaCorta(plan.medicionDesde)}).`
            : `Se mide desde el ${fechaCorta(plan.medicionDesde)}: lo anterior no se cuenta.`}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <MetaExtrusion
          avance={avance}
          conDatos={resumen.extrusionCargas > 0}
          sinMeta={cierreHoy ? `${textoCierre(cierreHoy)}: no se trabaja, así que el día no tiene meta.` : null}
          futuro={medido.desde > hoy}
          terceros={terceros}
          conRitmo={periodo !== "anio"}
        />
        <Indicadores resumen={resumen} />
      </div>

      {periodo !== "dia" && <ColumnasExtrusion rango={rango} medido={medido} resumen={resumen} plan={plan} />}

      <section className="flex flex-col gap-4">
        <h2 className="text-lg">Por máquina</h2>
        {SECTORES.map((s) => (
          <TablaMaquinas key={s} sector={s} maquinas={maquinas} resumen={resumen} rango={medido} ahora={ahora} cierres={plan.cierres} />
        ))}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">{periodo === "dia" ? "Cargas del día" : periodo === "anio" ? "Por mes" : "Por día"}</h2>
        {periodo === "dia" ? (
          tramos.length === 0 ? (
            <p className="rounded-btn border border-line p-4 text-sm">No hay cargas de la tablet en este día.</p>
          ) : (
            <ListaTramos tramos={tramos} ahora={ahora} conOt conSector />
          )
        ) : (
          <>
            <TablaDetalle rango={rango} maquinas={maquinas} resumen={resumen} hoy={hoy} cierres={plan.cierres} />
            <p className="text-xs">
              Cada sector en su unidad: kg, metros impresos y unidades confeccionadas. Lo que se cargó en kg en impresión o
              confección figura en la tabla por máquina.
            </p>
          </>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Paradas por motivo</h2>
        <TablaParadas resumen={resumen} />
        <p className="max-w-3xl text-xs">
          Cada parada cuenta desde que el operario pausó hasta que la máquina volvió a arrancar, solo en los días hábiles de
          la máquina. En las de un solo turno, el fin de turno se cuenta pero no suma horas: es el final normal del día.
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Por persona</h2>
        <TablaPersonas resumen={resumen} nombres={nombres} />
      </section>
    </div>
  );
}
