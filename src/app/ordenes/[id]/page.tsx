import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { resumenAvance, sectoresRequeridos, transicionesOtAdmin } from "@/lib/ot/etapas";
import { anchoFinalBobina, colorFilmTexto, fechaCorta, fechaIso, formatearMinutos, medidaTexto, tintasTexto } from "@/lib/ot/formato";
import { ESTADOS_OT_EDITABLES, ETIQUETA_ESTADO_OT, ETIQUETA_SECTOR } from "@/lib/ot/opciones";
import { cargarOrden } from "@/lib/ordenes";
import { pendienteEnIpn } from "@/lib/articulos";
import { etapasDeOrden } from "@/lib/produccion";
import { listarMaquinas, listarOperarios } from "@/lib/maquinas-datos";
import { tramosDeOrden } from "@/lib/tramos-datos";
import { ListaTramos } from "@/components/produccion/ListaTramos";
import { remitosDeOrden } from "@/lib/comprobantes";
import { imagenDeOrden, urlImagenOrden } from "@/lib/imagenes-ot";
import { hoyIso } from "@/lib/facturacion";
import { cambiarEstadoOrden } from "../actions";
import { BotonPasarAProduccion } from "./BotonPasarAProduccion";
import { BotonUrgente } from "./BotonUrgente";
import { bobinasDeOrden, bobinasParaPanel } from "@/lib/bobinas-datos";
import { bobinasPrevistas, tramosConBobinas, usaBobinas } from "@/lib/ot/bobinas";
import { PanelBobinas } from "@/components/produccion/PanelBobinas";
import { PanelEtapas } from "./PanelEtapas";
import { PanelImagen } from "./PanelImagen";
import { PanelArchivos } from "./PanelArchivos";
import { archivosDeOrden } from "@/lib/archivos-ot";
import { historialDe } from "@/lib/historial-datos";
import { formatoFechaHora, Historial } from "@/components/Historial";
import { PanelNotas } from "@/components/produccion/PanelNotas";
import { notasDeOrden } from "@/lib/notas-ot";
import { puedeBorrarNota } from "@/lib/ot/notas";
import { PanelRemitos } from "./PanelRemitos";
import { Pencil, Printer, Tag, Truck } from "lucide-react";

export default function OrdenPage({ params }: PageProps<"/ordenes/[id]">) {
  return (
    <AppShell active="/ordenes" title="Orden de trabajo" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando orden…</p>}>
        <Contenido params={params} />
      </Suspense>
    </AppShell>
  );
}

const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "long", timeZone: "America/Argentina/Buenos_Aires" });
const n0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const n2 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
const sd = (v: string | number | null) => (v === null || v === "" ? "—" : String(v));
const siNo = (b: boolean) => (b ? "Sí" : "No");

function Caja({ titulo, filas }: { titulo: string; filas: [string, string][] }) {
  return (
    <section className="rounded-btn border border-line p-4">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-foreground/70">{titulo}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        {filas.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-foreground/70">{k}</dt>
            <dd className="text-right font-semibold text-strong">{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

async function Contenido({ params }: { params: PageProps<"/ordenes/[id]">["params"] }) {
  const usuario = await requerirPermiso("ordenes.ver");
  const puedeEditar = tienePermiso(usuario, "ordenes.editar");
  const puedeFacturar = tienePermiso(usuario, "facturacion");
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n)) notFound();

  const [orden, etapas, remitos, imagen, historial, maquinas, operarios, tramos, bobinas, archivos, notas] = await Promise.all([
    cargarOrden(n),
    etapasDeOrden(n),
    remitosDeOrden(n),
    imagenDeOrden(n),
    historialDe("ot", n),
    listarMaquinas(),
    listarOperarios(),
    tramosDeOrden(n),
    bobinasDeOrden(n),
    archivosDeOrden(n),
    notasDeOrden(n),
  ]);
  if (!orden) notFound();
  const { o, cliente, creadoPor, presupuesto } = orden;
  const faltaEnIpn = await pendienteEnIpn(o.codigoInterno);
  const hayProblema = etapas.some((e) => e.problema);
  const d = o.datos;
  const c = o.calculo;
  const editable = ESTADOS_OT_EDITABLES.includes(o.estado);
  const anchoFinal = anchoFinalBobina(d, o.trabajo);
  const medidaFinalTexto = anchoFinal !== null ? `${n2.format(anchoFinal)} cm (bobina, según el trabajo)` : medidaTexto(d, c);
  const kgTxt = (v: number) => `${n2.format(v)} kg`;
  const ahora = new Date();

  return (
    <div className="flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl">OT {o.numero}</h2>
          <p className="mt-1 text-sm">
            {fecha.format(o.creadoEn)} · Creada por {creadoPor} · Entrega {fechaCorta(o.fechaEntrega)}
            {presupuesto && (
              <>
                {" "}
                · Presupuesto{" "}
                <Link href={`/presupuestos/${presupuesto.id}`} className="font-semibold text-brand hover:underline">
                  {presupuesto.numero}
                </Link>
              </>
            )}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2 text-right">
          <div className="flex flex-wrap justify-end gap-2">
            {d.prioridad === "Urgente" && (
              <span className="rounded-btn aviso-error px-3 py-1 text-sm font-bold uppercase">Urgente</span>
            )}
            <span className="rounded-btn bg-tint px-3 py-1 text-sm font-semibold text-brand">{ETIQUETA_ESTADO_OT[o.estado]}</span>
          </div>
          {etapas.length > 0 && <p className="text-xs text-foreground/70">{resumenAvance(etapas)}</p>}
          {(puedeEditar || tienePermiso(usuario, "produccion.control")) && (o.estado === "pendiente" || o.estado === "en_produccion") && (
            <BotonUrgente ordenId={o.id} urgente={d.prioridad === "Urgente"} />
          )}
        </div>
      </div>

      {hayProblema && (
        <p className="rounded-btn aviso-error px-4 py-3 text-sm font-semibold">Un sector avisó un problema en esta orden. Revisá el avance más abajo.</p>
      )}

      {puedeEditar && o.estado === "pendiente" && (
        <BotonPasarAProduccion ordenId={o.id} etapas={sectoresRequeridos(d).map((s) => ETIQUETA_SECTOR[s])} />
      )}

      {etapas.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Avance en producción</p>
          <PanelEtapas
            etapas={etapas}
            datos={d}
            bobinas={bobinas}
            calculo={c}
            estadoOt={o.estado}
            ahora={ahora}
            soloLectura={!puedeEditar || !tienePermiso(usuario, "produccion.tablet")}
            puedeResolver={puedeEditar}
            puedeAsignar={puedeEditar || tienePermiso(usuario, "produccion.control")}
            maquinas={maquinas}
            maquinaOt={d.extrusion.maquina}
            operarios={operarios}
            tramos={tramos}
          />
          {(bobinas.length > 0 || usaBobinas(d)) && (
            <PanelBobinas
              bobinas={bobinasParaPanel(bobinas)}
              previstas={bobinasPrevistas(d)}
              mtsPorBobina={d.extrusion.mtsPorBobina}
              kgPorMetro={d.extrusion.metros > 0 && o.calculo.kgTotal > 0 ? o.calculo.kgTotal / d.extrusion.metros : null}
              conImpresion={etapas.some((e) => e.sector === "impresion")}
              supervisa={puedeEditar || tienePermiso(usuario, "produccion.control")}
            />
          )}
          {tramos.length > 0 && (
            <details className="rounded-btn border border-line p-3">
              <summary className="cursor-pointer text-sm font-semibold text-strong">Tramos de trabajo ({tramos.length})</summary>
              <div className="mt-2">
                <ListaTramos tramos={tramos} ahora={ahora} conSector borrable={puedeEditar || tienePermiso(usuario, "produccion.control")} conBobinas={tramosConBobinas(bobinas)} />
              </div>
            </details>
          )}
        </div>
      )}

      <section className="grid grid-cols-1 gap-4 rounded-btn border border-line p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Cliente</p>
          <p className="font-semibold text-strong">{cliente.razonSocial}</p>
          {o.oc && <p className="text-sm">OC {o.oc}</p>}
        </div>
        <div className="lg:col-span-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Trabajo</p>
          <p className="font-semibold text-strong">{o.trabajo}</p>
          {d.descripcionMaterial && <p className="text-sm">{d.descripcionMaterial}</p>}
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">Cód. interno</p>
          <p className="font-semibold text-strong">{sd(o.codigoInterno)}</p>
          {faltaEnIpn &&
            (tienePermiso(usuario, "articulos.ver") ? (
              <Link href="/articulos#para-ipn" className="text-sm font-semibold text-brand hover:underline">
                Código nuevo: falta darlo de alta en iPN
              </Link>
            ) : (
              <p className="text-sm font-semibold">Código nuevo: falta darlo de alta en iPN</p>
            ))}
          <p className="text-sm">Tiempo total estimado: {formatearMinutos(c.tiempoTotalMin)}</p>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Caja
          titulo="Extrusión"
          filas={[
            ["Máquina", sd(d.extrusion.maquina)],
            ["Ancho de film × micronaje", `${n2.format(d.extrusion.medida)} cm × ${n0.format(d.extrusion.micronaje)} mic`],
            ["Metros", `${n0.format(d.extrusion.metros)} m${d.extrusion.mtsPorBobina ? ` · ${n0.format(d.extrusion.mtsPorBobina)} m/bob` : ""}`],
            ["Material", `${sd(d.extrusion.material)} · ${sd(colorFilmTexto(d.extrusion))} · ${sd(d.extrusion.bobinaTipo)}`],
            ["Kg totales", kgTxt(c.kgTotal)],
            ["Material / lineal / master", `${n1.format(c.kgMaterial)} / ${n1.format(c.kgLineal)} / ${n2.format(c.kgMaster)} kg`],
            ["Bobinas", c.totalBobinas > 0 ? `${n1.format(c.totalBobinas)} · ${kgTxt(c.kgPorBobina)} c/u` : "—"],
            ["Grado", sd(d.extrusion.gradoMaster)],
            ["Tiempo estimado", formatearMinutos(c.tiempoExtrusionMin)],
          ]}
        />
        <Caja
          titulo="Impresión"
          filas={[
            ["Cilindro", d.impresion.cilindro ? `${n2.format(d.impresion.cilindro)} cm` : "—"],
            ["Bolsas por vuelta", d.impresion.posturas === null ? "Continuo" : String(d.impresion.posturas)],
            ["Colores / caras", `${d.impresion.colores} / ${d.impresion.caras}`],
            ["Colores", tintasTexto(d.impresion)],
            ["Caras iguales", sd(d.impresion.carasIguales)],
            ["Postura", sd(d.impresion.postura)],
            [
              "Marcas",
              [
                d.impresion.tacoReg && "Taco Reg",
                d.impresion.tacoGp && "Taco GP",
                d.impresion.infoAdic && "Info adic.",
                d.impresion.abierto1Lado && "Ab 1/Lado",
                d.impresion.refilado && "Refilado",
                d.impresion.otros && "Otros",
              ]
                .filter(Boolean)
                .join(", ") || "—",
            ],
            ["Montaje + impresión", `${formatearMinutos(c.tiempoMontadoMin)} + ${formatearMinutos(c.tiempoImpresionMin)}`],
            ["Tiempo estimado", formatearMinutos(c.tiempoImpresionTotalMin)],
          ]}
        />
        <Caja
          titulo="Confección"
          filas={[
            ["Tipo", d.confeccion.tipo],
            ["Medida final", medidaFinalTexto],
            ["Bolsas aprox.", c.bolsasAprox > 0 ? n0.format(c.bolsasAprox) : "—"],
            ["Abierto / refilado", `${sd(d.confeccion.abierto)} / ${sd(d.confeccion.refilado)}`],
            ["Perforación / adhesivo", `${sd(d.confeccion.perforacion)} / ${sd(d.confeccion.adhesivo)}`],
            ["Ultrasonido / troquelado", `${sd(d.confeccion.ultrasonido)} / ${sd(d.confeccion.troquelado)}`],
            ["Troquel manual", sd(d.confeccion.troquelManual)],
            ["Pista", d.confeccion.pista],
            ["Tiempo estimado", formatearMinutos(c.tiempoConfeccionMin)],
          ]}
        />
        <Caja
          titulo="Embalaje"
          filas={[
            ["Tipo", d.embalaje.tipo === "Bob" ? "Bobina" : "Bolsa"],
            ["Paquete individual", `${n0.format(d.rendimientos.unidPaqueteInd)} u · ${kgTxt(c.kgPorPaqueteInd)}`],
            [
              "Paquete grande",
              `${n0.format(d.rendimientos.unidPaqueteGde)} u · ${kgTxt(c.kgPorPaqueteGde)} · ${n1.format(c.totalPaquetesGde)} paq.`,
            ],
            ["Funda", `${sd(d.embalaje.funda)} · ${sd(d.embalaje.fundaMedida)}`],
            ["Pallet", sd(d.embalaje.pallet)],
            ["Envío por transporte", siNo(d.embalaje.envioTransporte)],
          ]}
        />
      </div>

      {(d.nota || d.observaciones || d.muestra) && (
        <section className="grid grid-cols-1 gap-4 rounded-btn border border-line p-4 md:grid-cols-3">
          {(
            [
              ["Nota", d.nota],
              ["Observaciones", d.observaciones],
              ["Muestra", d.muestra],
            ] as const
          ).map(([k, v]) =>
            v ? (
              <div key={k}>
                <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">{k}</p>
                <p className="whitespace-pre-line text-sm">{v}</p>
              </div>
            ) : null,
          )}
        </section>
      )}

      <PanelNotas ordenId={o.id} notas={notas.map((x) => ({ id: x.id, autor: x.autor, fecha: formatoFechaHora(x.creadoEn), texto: x.texto, borrable: puedeBorrarNota(usuario, x.autorId) }))} />

      <PanelImagen ordenId={o.id} imagen={imagen} url={imagen ? urlImagenOrden(o.id, imagen) : null} soloLectura={!puedeEditar} />

      <PanelArchivos
        ordenId={o.id}
        archivos={archivos.map((a) => ({ id: a.id, nombre: a.nombre, mime: a.mime, tamano: a.tamano, origen: a.origen, fecha: fechaCorta(fechaIso(a.creadoEn)) }))}
        soloLectura={!puedeEditar}
      />

      <PanelRemitos
        ordenId={o.id}
        remitos={remitos}
        transporteInicial={cliente.transporte ?? ""}
        cantidadSugerida={d.embalaje.tipo === "Bob" ? c.kgTotal : c.bolsasAprox > 0 ? c.bolsasAprox : null}
        unidadSugerida={d.embalaje.tipo === "Bob" ? "kg" : "unidades"}
        hoy={hoyIso()}
        cancelada={o.estado === "cancelada"}
        soloLectura={!puedeFacturar}
      />

      <Historial entradas={historial} />

      <section className="flex flex-wrap items-end gap-4 rounded-btn border border-line bg-tint p-4">
        <a href={`/ordenes/${o.id}/pdf`} target="_blank" rel="noopener" className="btn btn-primary">
          <Printer size={18} aria-hidden="true" /> Imprimir OT
        </a>
        <form action={`/ordenes/${o.id}/cartel`} target="_blank" className="flex flex-wrap items-end gap-2">
          <label className="etiqueta">
            Cantidad en el pallet
            <input name="cantidad" inputMode="numeric" className="input w-32" placeholder={n0.format(d.rendimientos.unidPaqueteGde)} />
          </label>
          <label className="etiqueta">
            Observaciones
            <input name="obs" className="input w-48" />
          </label>
          <button type="submit" className="btn btn-secondary">
            <Tag size={18} aria-hidden="true" /> Cartel de pallet
          </button>
        </form>
        <Link href={`/ordenes/${o.id}/etiqueta`} className="btn btn-secondary">
          <Truck size={18} aria-hidden="true" /> Etiqueta de transporte
        </Link>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {puedeEditar && editable && (
          <Link href={`/ordenes/${o.id}/editar`} className="btn btn-secondary">
            <Pencil size={18} aria-hidden="true" /> Editar
          </Link>
        )}
        {puedeEditar && editable && etapas.length > 0 && <span className="text-xs text-foreground/70">Al editar se ajustan las etapas que todavía no empezaron.</span>}
        {puedeEditar && transicionesOtAdmin(o.estado, etapas).map((s) => (
          <form key={s} action={cambiarEstadoOrden}>
            <input type="hidden" name="id" value={o.id} />
            <input type="hidden" name="estado" value={s} />
            <button type="submit" className="btn btn-secondary">
              Marcar como {ETIQUETA_ESTADO_OT[s].toLowerCase()}
            </button>
          </form>
        ))}
        <Link href="/ordenes" className="ml-auto text-sm font-semibold text-brand hover:underline">
          ← Volver al listado
        </Link>
      </div>
    </div>
  );
}
