import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArrowLeft, FileText, TriangleAlert } from "lucide-react";
import { AccionesEtapa } from "@/components/produccion/AccionesEtapa";
import { BotonProblema } from "@/components/produccion/BotonProblema";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { accionesDisponibles, estaHabilitada, sectorQueBloquea, tiempoEstimadoMin } from "@/lib/ot/etapas";
import { fichaSector } from "@/lib/ot/ficha-sector";
import { fechaCorta, formatearMinutos } from "@/lib/ot/formato";
import { ETIQUETA_ESTADO_ETAPA, ETIQUETA_SECTOR, ETIQUETA_UNIDAD } from "@/lib/ot/opciones";
import { cargarTarea } from "@/lib/produccion";
import { imagenDeOrden, urlImagenOrden } from "@/lib/imagenes-ot";
import { maquinasDelSector, maquinaSugerida, operariosDelSector } from "@/lib/maquinas";
import { listarMaquinas, listarOperarios } from "@/lib/maquinas-datos";
import { tramosDeEtapa } from "@/lib/tramos-datos";
import { bobinasDeOrden, bobinasParaPanel } from "@/lib/bobinas-datos";
import { bobinasPrevistas, cargaPorBobinas, tramosConBobinas, usaBobinas } from "@/lib/ot/bobinas";
import { PanelBobinas } from "@/components/produccion/PanelBobinas";
import { avanceEtapa, medidaParaRitmo, objetivoSector, tiempoRestante } from "@/lib/pantalla";
import { ListaTramos } from "@/components/produccion/ListaTramos";
import { PanelNotas } from "@/components/produccion/PanelNotas";
import { formatoFechaHora } from "@/components/Historial";
import { notasDeOrden } from "@/lib/notas-ot";
import { puedeBorrarNota } from "@/lib/ot/notas";
import { Cronometro } from "../Cronometro";

export default function TareaPage({ params }: PageProps<"/produccion/[etapaId]">) {
  return (
    <Suspense fallback={<p className="text-lg">Cargando tarea…</p>}>
      <Tarea params={params} />
    </Suspense>
  );
}

const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

async function Tarea({ params }: { params: PageProps<"/produccion/[etapaId]">["params"] }) {
  const u = await requerirPermiso("produccion.tablet");
  const esAdmin = tienePermiso(u, "ordenes.editar"); // supervisa: fuerza acciones fuera de orden y reabre
  const { etapaId } = await params;
  const n = Number(etapaId);
  if (!Number.isInteger(n)) notFound();
  const t = await cargarTarea(n);
  if (!t) notFound();
  const [imagen, maquinas, operarios, tramos, bobinas, notas] = await Promise.all([
    imagenDeOrden(t.orden.o.id),
    listarMaquinas(),
    listarOperarios(),
    tramosDeEtapa(n),
    bobinasDeOrden(t.orden.o.id),
    notasDeOrden(t.orden.o.id),
  ]);
  // La tablet de un sector solo ve las tareas de ese sector.
  if (!esAdmin && t.etapa.sector !== u.sector) notFound();

  const { etapa, todas, orden } = t;
  const { o, cliente } = orden;
  const habilitada = estaHabilitada(etapa, todas);
  const acciones = accionesDisponibles(etapa, { habilitada, esAdmin });
  const bloqueadaPor = habilitada ? null : sectorQueBloquea(etapa, todas);
  const enProduccion = o.estado === "en_produccion";
  const volver = esAdmin && !u.sector ? `/produccion?sector=${etapa.sector}` : "/produccion";
  const enCurso = etapa.estado === "en_curso";
  const delSector = maquinasDelSector(maquinas, etapa.sector);
  const maquinaActual = etapa.maquinaId ? maquinas.find((m) => m.id === etapa.maquinaId)?.nombre : null;
  const ultimo = tramos.at(-1);
  const trabajando = ultimo && ultimo.fin === null ? ultimo.operario : null;
  const ahora = new Date();
  const conBobinas = usaBobinas(o.datos);
  const tramoAbiertoId = ultimo && ultimo.fin === null ? ultimo.id : null;
  const delTramo = cargaPorBobinas({ datos: o.datos, bobinas, sector: etapa.sector, tramoAbiertoId, unidadEtapa: etapa.unidadProducido });
  const supervisa = esAdmin || tienePermiso(u, "produccion.control");
  // Lo que falta, como en la guia de extrusion: pendiente / ritmo (el real desde la media hora; si no, el de la OT).
  const medida = medidaParaRitmo(etapa, delTramo?.producido ?? null, ahora);
  const avance = avanceEtapa(medida.producido, etapa.unidadProducido, objetivoSector(o.datos, o.calculo, etapa.sector));
  const restante =
    etapa.estado === "en_curso" || etapa.estado === "pausada"
      ? tiempoRestante(avance, medida.minutos, tiempoEstimadoMin(etapa.sector, o.calculo))
      : null;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href={volver} className="mb-2 inline-flex items-center gap-1 text-base font-semibold text-brand hover:underline">
            <ArrowLeft size={18} aria-hidden="true" /> Volver a la cola
          </Link>
          <h1 className="text-3xl">
            OT {o.numero} · {ETIQUETA_SECTOR[etapa.sector]}
          </h1>
          <p className="text-xl font-semibold text-strong">{cliente.razonSocial}</p>
          <p className="text-lg">{o.trabajo}</p>
          <p className="text-base">
            Entrega {fechaCorta(o.fechaEntrega)}
            {o.codigoInterno && ` · Cód. ${o.codigoInterno}`}
          </p>
        </div>
        <div className="flex flex-col items-start gap-1 sm:items-end sm:text-right">
          <span className={`rounded-btn px-3 py-2 text-lg font-semibold ${enCurso ? "bg-brand text-white" : "bg-tint text-brand"}`}>
            {ETIQUETA_ESTADO_ETAPA[etapa.estado]}
          </span>
          {maquinaActual && (
            <p className="text-lg font-semibold text-strong">
              Máquina: {maquinaActual}
              {trabajando && ` · ${trabajando}`}
            </p>
          )}
          <p className="text-base">
            Trabajado:{" "}
            <span className="font-semibold text-strong">
              <Cronometro minutosBase={etapa.minutosTrabajados} desde={enCurso && etapa.ultimoInicioEn ? etapa.ultimoInicioEn.toISOString() : null} />
            </span>
            {" · "}estimado {formatearMinutos(tiempoEstimadoMin(etapa.sector, o.calculo))}
          </p>
          {avance && avance.objetivo !== null && (
            <p className="text-base tabular-nums">
              Lleva <span className="font-semibold text-strong">{n1.format(avance.hecho)}</span> de {n1.format(avance.objetivo)}{" "}
              {ETIQUETA_UNIDAD[avance.unidad]}
              {restante && (
                <>
                  {" · faltan "}
                  <span className="font-semibold text-strong">~{formatearMinutos(restante.minutos)}</span>
                  {` a ${n1.format(restante.ritmo >= 100 ? Math.round(restante.ritmo) : restante.ritmo)} ${ETIQUETA_UNIDAD[restante.unidad]}/h ${restante.real ? "(ritmo real)" : "(estimado)"}`}
                </>
              )}
            </p>
          )}
          {etapa.producido !== null && etapa.unidadProducido && (
            <p className="text-base">
              Cargado: {n1.format(etapa.producido)} {ETIQUETA_UNIDAD[etapa.unidadProducido]}
              {etapa.merma !== null && ` · scrap ${n1.format(etapa.merma)} kg`}
            </p>
          )}
        </div>
      </div>

      {etapa.problema && (
        <p className="rounded-btn aviso-error p-4 text-lg">
          <TriangleAlert size={22} className="mr-2 inline-block align-[-5px]" aria-hidden="true" />
          Problema avisado: {etapa.problemaNota}
        </p>
      )}

      {!enProduccion && <p className="rounded-btn aviso-atencion p-4 text-lg">Esta orden no está en producción.</p>}
      {enProduccion && bloqueadaPor && (
        <p className="rounded-btn aviso-atencion p-4 text-lg">Todavía no terminó {ETIQUETA_SECTOR[bloqueadaPor]}. Cuando termine, aparece en «Para hacer».</p>
      )}

      {enProduccion && (
        <AccionesEtapa
          etapaId={etapa.id}
          sector={etapa.sector}
          acciones={acciones}
          grande
          acumulado={{ producido: etapa.producido, unidad: etapa.unidadProducido, merma: etapa.merma }}
          maquinas={delSector.map((m) => ({ id: m.id, nombre: m.nombre }))}
          maquinaSugerida={etapa.maquinaId ?? maquinaSugerida(maquinas, etapa.sector, o.datos.extrusion.maquina)}
          operarios={operariosDelSector(operarios, etapa.sector).map((x) => ({ id: x.id, nombre: x.nombre }))}
          // Quien inicio sesion en la tablet del sector es quien esta en la maquina; si no, el del ultimo tramo.
          operarioSugerido={u.sector === etapa.sector ? u.id : (ultimo?.operarioId ?? null)}
          porBobinas={delTramo ?? undefined}
        />
      )}

      {conBobinas && (
        <PanelBobinas
          bobinas={bobinasParaPanel(bobinas)}
          previstas={bobinasPrevistas(o.datos)}
          mtsPorBobina={o.datos.extrusion.mtsPorBobina}
          kgPorMetro={o.datos.extrusion.metros > 0 && o.calculo.kgTotal > 0 ? o.calculo.kgTotal / o.datos.extrusion.metros : null}
          conImpresion={todas.some((e) => e.sector === "impresion")}
          sector={etapa.sector}
          etapaId={etapa.id}
          trabajando={enProduccion && enCurso && tramoAbiertoId !== null}
          tramoAbiertoId={tramoAbiertoId}
          supervisa={supervisa}
          grande
        />
      )}

      <PanelNotas ordenId={o.id} grande notas={notas.map((x) => ({ id: x.id, autor: x.autor, fecha: formatoFechaHora(x.creadoEn), texto: x.texto, borrable: puedeBorrarNota(u, x.autorId) }))} />

      {tramos.length > 0 && (
        <section className="rounded-btn border border-line p-4">
          <p className="mb-3 text-base font-semibold uppercase tracking-wide text-foreground/70">Cargas de esta tarea</p>
          <ListaTramos tramos={tramos} ahora={ahora} grande borrable={supervisa} conBobinas={tramosConBobinas(bobinas)} />
        </section>
      )}

      <section className="rounded-btn border border-line p-4">
        <p className="mb-3 text-base font-semibold uppercase tracking-wide text-foreground/70">Ficha de {ETIQUETA_SECTOR[etapa.sector]}</p>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-lg md:grid-cols-2">
          {fichaSector(o.datos, o.calculo, etapa.sector).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-line py-1">
              <dt className="text-foreground/70">{k}</dt>
              <dd className="text-right font-semibold text-strong">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {imagen && (
        <section className="rounded-btn border border-line p-4">
          <p className="mb-3 text-base font-semibold uppercase tracking-wide text-foreground/70">Así tiene que quedar la bolsa</p>
          <a href={urlImagenOrden(o.id, imagen)} target="_blank" rel="noopener" title="Ver a tamaño completo" className="block">
            {/* eslint-disable-next-line @next/next/no-img-element -- imagen servida por nuestra ruta */}
            <img src={urlImagenOrden(o.id, imagen)} alt="Muestra de la bolsa con el logo" className="max-h-[28rem] max-w-full rounded-btn border border-line bg-tint object-contain" />
          </a>
        </section>
      )}

      {(o.datos.nota || o.datos.observaciones || o.datos.muestra) && (
        <section className="grid grid-cols-1 gap-4 rounded-btn border border-line p-4 md:grid-cols-3">
          {(
            [
              ["Nota", o.datos.nota],
              ["Observaciones de la OT", o.datos.observaciones],
              ["Muestra", o.datos.muestra],
            ] as const
          ).map(([k, v]) =>
            v ? (
              <div key={k}>
                <p className="text-base font-semibold uppercase tracking-wide text-foreground/70">{k}</p>
                <p className="whitespace-pre-line text-lg">{v}</p>
              </div>
            ) : null,
          )}
        </section>
      )}

      {etapa.observaciones && (
        <section className="rounded-btn border border-line p-4">
          <p className="mb-2 text-base font-semibold uppercase tracking-wide text-foreground/70">Observaciones del sector</p>
          <p className="whitespace-pre-line text-lg">{etapa.observaciones}</p>
        </section>
      )}

      <BotonProblema etapaId={etapa.id} grande />

      <div className="flex flex-wrap gap-3">
        <a href={`/ordenes/${o.id}/pdf`} target="_blank" rel="noopener" className="btn btn-xl btn-secondary">
          <FileText size={24} aria-hidden="true" /> Ver OT completa (PDF)
        </a>
        <Link href={volver} className="btn btn-xl btn-secondary">
          <ArrowLeft size={24} aria-hidden="true" /> Volver a la cola
        </Link>
      </div>
    </div>
  );
}
