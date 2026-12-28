import { Suspense } from "react";
import { connection } from "next/server";
import { Clock, TriangleAlert, UserRound } from "lucide-react";
import { Cronometro } from "@/app/produccion/Cronometro";
import { datoClaveSector } from "@/lib/ot/ficha-sector";
import { ZONA_HORARIA, fechaIso, formatearMinutos } from "@/lib/ot/formato";
import { ETIQUETA_ESTADO_ETAPA, ETIQUETA_SECTOR, type Sector, type UnidadProducido } from "@/lib/ot/opciones";
import { ETIQUETA_MOTIVO } from "@/lib/ot/tramos";
import {
  avanceEtapa,
  colaDeMaquina,
  esUrgente,
  estadoMaquina,
  normalizarCodigo,
  objetivoSector,
  repartirPantalla,
  urgenciaEntrega,
  type Avance,
  type Urgencia,
} from "@/lib/pantalla";
import { datosPantalla, pantallaPorCodigo, type DatosPantalla } from "@/lib/pantallas-datos";
import type { TareaCola } from "@/lib/produccion";
import { FormCodigo } from "../FormCodigo";
import { Refresco } from "../Refresco";
import { Reloj } from "../Reloj";

/**
 * Pantalla de TV de un sector (/tv/CODIGO, sin login): que hace cada maquina,
 * que sigue y que viene de otro sector. Solo se mira; se carga en la tablet.
 */
export default function PantallaPage({ params }: PageProps<"/tv/[codigo]">) {
  return (
    <Suspense fallback={<p className="m-auto text-[2rem]">Cargando…</p>}>
      <Pantalla params={params} />
    </Suspense>
  );
}

const n0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat("es-AR", { style: "percent", maximumFractionDigits: 0 });
const horaCorta = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA_HORARIA, hour: "2-digit", minute: "2-digit", hour12: false });
const horaLarga = new Intl.DateTimeFormat("es-AR", { timeZone: ZONA_HORARIA, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const UNIDAD: Record<UnidadProducido, string> = { kg: "kg", m: "m", unidades: "bolsas" };

/** "2026-12-19" -> "19/12": en la tele el año sobra. */
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Renglones de las listas de abajo: con maquinas arriba entran menos. */
const RENGLONES_CON_MAQUINAS = 4;
const RENGLONES_SIN_MAQUINAS = 9;

async function Pantalla({ params }: { params: PageProps<"/tv/[codigo]">["params"] }) {
  const { codigo: crudo } = await params;
  await connection();
  const ahora = new Date();
  const codigo = normalizarCodigo(crudo);
  const pantalla = codigo ? await pantallaPorCodigo(codigo, ahora) : null;
  if (!codigo || !pantalla) {
    return (
      <FormCodigo
        titulo="Esta pantalla no está habilitada"
        error="El código no existe o se cambió. Pedile al encargado el código nuevo de la pantalla."
      />
    );
  }

  const sector = pantalla.sector;
  const d = await datosPantalla(sector);
  const r = repartirPantalla(d.tareas, d.maquinas);
  const hoy = fechaIso(ahora);
  const tarjetas = r.porMaquina.length + (r.sinMaquina.length > 0 ? 1 : 0);
  const renglones = tarjetas > 0 ? RENGLONES_CON_MAQUINAS : RENGLONES_SIN_MAQUINAS;
  const trabajando = r.porMaquina.filter((x) => estadoMaquina(x.tareas) === "trabajando").length;
  // Extrusion es el primer sector: nada le llega de otro, y "Para hacer" usa todo el ancho.
  const conDespues = sector !== "extrusion";
  // Sin esa columna, si no entra en un renglon por trabajo, la lista va en dos columnas.
  const dosColumnas = !conDespues && r.paraHacer.length > renglones;
  const enLista = dosColumnas ? renglones * 2 : renglones;

  return (
    <>
      <header className="flex items-center justify-between gap-[1.5rem] border-b border-line bg-tint px-[1.5rem] py-[0.7rem]">
        <div className="flex items-baseline gap-[1.2rem]">
          <h1 className="text-[2.6rem] font-extrabold uppercase leading-none tracking-wide text-strong">{ETIQUETA_SECTOR[sector]}</h1>
          <p className="text-[1.2rem]">
            {r.porMaquina.length > 0 && `${trabajando} de ${r.porMaquina.length} máquinas trabajando · `}
            {r.paraHacer.length} para hacer
          </p>
        </div>
        <Reloj />
      </header>

      <main className="flex min-h-0 flex-1 flex-col gap-[1rem] px-[1.5rem] py-[1rem]">
        {tarjetas > 0 && (
          <section
            aria-label="Máquinas"
            className="grid gap-[0.9rem]"
            style={{ gridTemplateColumns: `repeat(${Math.min(tarjetas, 4)}, minmax(0, 1fr))` }}
          >
            {r.porMaquina.map(({ maquina, tareas }) => (
              <TarjetaMaquina
                key={maquina.id}
                nombre={maquina.nombre}
                tareas={tareas}
                d={d}
                sector={sector}
                hoy={hoy}
                cola={colaDeMaquina(r.paraHacer, r.despues, d.sugeridas, maquina.nombre, COLA_EN_TARJETA)}
              />
            ))}
            {r.sinMaquina.length > 0 && (
              <TarjetaMaquina
                nombre={sector === "extrusion" ? "Fuera de planta" : "Sin máquina"}
                tareas={r.sinMaquina}
                d={d}
                sector={sector}
                hoy={hoy}
              />
            )}
          </section>
        )}

        <div className={`grid min-h-0 flex-1 gap-[1.5rem] ${conDespues ? "grid-cols-[minmax(0,2fr)_minmax(0,1fr)]" : "grid-cols-1"}`}>
          <section className="flex min-h-0 flex-col overflow-hidden">
            <Titulo texto="Para hacer" cantidad={r.paraHacer.length} />
            {r.paraHacer.length === 0 ? (
              <p className="py-[0.6rem] text-[1.3rem]">No hay trabajos esperando en este sector.</p>
            ) : (
              <>
                {/* En dos columnas se lee de arriba abajo: 1 a 4 a la izquierda, 5 a 8 a la derecha. */}
                <ol
                  className={dosColumnas ? "grid grid-flow-col grid-cols-2 gap-x-[1.5rem]" : "flex flex-col"}
                  style={dosColumnas ? { gridTemplateRows: `repeat(${renglones}, auto)` } : undefined}
                >
                  {r.paraHacer.slice(0, enLista).map((t, i) => (
                    <RenglonParaHacer key={t.etapa.id} t={t} n={i + 1} d={d} sector={sector} hoy={hoy} />
                  ))}
                </ol>
                <Mas cantidad={r.paraHacer.length - enLista} />
              </>
            )}
          </section>

          {conDespues && (
            <section className="flex min-h-0 flex-col overflow-hidden">
              <Titulo texto="Vienen después" cantidad={r.despues.length} />
              {r.despues.length === 0 ? (
                <p className="py-[0.6rem] text-[1.1rem]">Nada en los sectores anteriores.</p>
              ) : (
                <>
                  <ul className="flex flex-col">
                    {r.despues.slice(0, renglones).map((t) => (
                      <RenglonDespues key={t.etapa.id} t={t} d={d} hoy={hoy} />
                    ))}
                  </ul>
                  <Mas cantidad={r.despues.length - renglones} />
                </>
              )}
            </section>
          )}
        </div>
      </main>

      <footer className="flex items-center justify-between gap-[1rem] border-t border-line px-[1.5rem] py-[0.4rem] text-[0.95rem]">
        <Refresco codigo={codigo} actualizado={horaLarga.format(ahora)} />
        <span>{pantalla.nombre}</span>
      </footer>
    </>
  );
}

/** Cuantas OT asignadas lista cada tarjeta de maquina. */
const COLA_EN_TARJETA = 3;

function MarcaUrgente() {
  return (
    <span className="aviso-error shrink-0 rounded-btn px-[0.4rem] py-[0.05rem] align-middle text-[0.85rem] font-extrabold uppercase">
      Urgente
    </span>
  );
}

function Titulo({ texto, cantidad }: { texto: string; cantidad: number }) {
  return (
    <h2 className="border-b-2 border-line pb-[0.3rem] text-[1.3rem] font-bold uppercase tracking-wide text-strong">
      {texto} <span className="font-normal text-foreground">({cantidad})</span>
    </h2>
  );
}

function Mas({ cantidad }: { cantidad: number }) {
  if (cantidad <= 0) return null;
  return <p className="pt-[0.3rem] text-[1.1rem] font-semibold">y {cantidad} más…</p>;
}

const ESTILO_ESTADO = {
  trabajando: { borde: "border-brand", pill: "bg-brand text-white", texto: "Trabajando" },
  parada: { borde: "border-[color:var(--warn-fg)]", pill: "aviso-atencion", texto: "Parada" },
  libre: { borde: "border-line", pill: "bg-tint", texto: "Libre" },
} as const;

function TarjetaMaquina({
  nombre,
  tareas,
  d,
  sector,
  hoy,
  cola,
}: {
  nombre: string;
  tareas: TareaCola[];
  d: DatosPantalla;
  sector: Sector;
  hoy: string;
  /** Lo asignado a esta maquina que todavia no arranco. */
  cola?: { tareas: TareaCola[]; resto: number };
}) {
  const estado = estadoMaquina(tareas);
  const e = ESTILO_ESTADO[estado];
  const [principal, ...otras] = tareas;
  return (
    <article className={`flex min-w-0 flex-col gap-[0.3rem] rounded-btn border-[3px] bg-surface px-[0.8rem] py-[0.7rem] ${e.borde}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-[0.5rem] gap-y-[0.2rem]">
        <h2 className="text-[1.3rem] font-bold leading-tight text-strong">{nombre}</h2>
        <span className={`shrink-0 rounded-btn px-[0.45rem] py-[0.1rem] text-[0.85rem] font-bold uppercase ${e.pill}`}>{e.texto}</span>
      </div>
      {principal ? (
        <TrabajoEnMaquina t={principal} d={d} sector={sector} hoy={hoy} />
      ) : (
        <p className="text-[1.15rem] text-foreground/70">Sin trabajo en curso.</p>
      )}
      {otras.map((t) => (
        <p key={t.etapa.id} className="truncate border-t border-line pt-[0.3rem] text-[1rem]">
          También: <span className="font-semibold text-strong">OT {t.orden.numero}</span> ({ETIQUETA_ESTADO_ETAPA[t.etapa.estado].toLowerCase()}) · {t.cliente}
        </p>
      ))}
      {cola && cola.tareas.length > 0 && (
        <div className="mt-auto flex flex-col border-t border-line pt-[0.3rem]">
          <p className="text-[0.9rem] font-bold uppercase tracking-wide text-foreground/70">Siguen en esta máquina</p>
          <ol className="flex flex-col">
            {cola.tareas.map((t, i) => {
              const espera = d.esperan.get(t.etapa.id);
              return (
                <li key={t.etapa.id} className="flex min-w-0 items-baseline gap-[0.4rem] text-[1.05rem] leading-snug">
                  <span className="shrink-0 font-bold tabular-nums">{i + 1}.</span>
                  {esUrgente(t.orden.datos) && <MarcaUrgente />}
                  <span className="truncate">
                    <span className="font-semibold text-strong">OT {t.orden.numero}</span> · {t.cliente}
                    {espera && <span className="text-foreground/70"> · espera {ETIQUETA_SECTOR[espera.sector]}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
          {cola.resto > 0 && <p className="text-[0.95rem]">y {cola.resto} más…</p>}
        </div>
      )}
    </article>
  );
}

function TrabajoEnMaquina({ t, d, sector, hoy }: { t: TareaCola; d: DatosPantalla; sector: Sector; hoy: string }) {
  const pausa = t.etapa.estado === "pausada" ? d.pausas.get(t.etapa.id) : undefined;
  const avance = d.avances.get(t.etapa.id) ?? avanceEtapa(t.etapa.producido, t.etapa.unidadProducido, objetivoSector(t.orden.datos, t.orden.calculo, sector));
  const restante = d.restantes.get(t.etapa.id);
  return (
    <div className="flex min-w-0 flex-col gap-[0.25rem]">
      <p className="flex items-center gap-[0.5rem] truncate whitespace-nowrap text-[1.6rem] font-extrabold leading-tight text-strong">
        OT {t.orden.numero}
        {esUrgente(t.orden.datos) && <MarcaUrgente />}
      </p>
      <p className="truncate text-[1.25rem] font-semibold text-strong">{t.cliente}</p>
      <p className="truncate text-[1rem]">{t.orden.trabajo}</p>
      <div className="flex flex-wrap items-center gap-x-[1rem] gap-y-[0.2rem] text-[1.15rem]">
        {t.operario && (
          <span className="flex items-center gap-[0.4rem] font-semibold text-strong">
            <UserRound className="h-[1.2rem] w-[1.2rem]" aria-hidden="true" /> {t.operario}
          </span>
        )}
        <span className="flex items-center gap-[0.4rem] tabular-nums">
          <Clock className="h-[1.2rem] w-[1.2rem]" aria-hidden="true" />
          <Cronometro
            minutosBase={t.etapa.minutosTrabajados}
            desde={t.etapa.estado === "en_curso" && t.etapa.ultimoInicioEn ? t.etapa.ultimoInicioEn.toISOString() : null}
          />
        </span>
        <Entrega fecha={t.orden.fechaEntrega} hoy={hoy} />
      </div>
      {pausa !== undefined && (
        <p className="aviso-atencion rounded-btn px-[0.6rem] py-[0.2rem] text-[1.1rem] font-semibold">
          Parada{pausa.desde ? ` desde las ${horaCorta.format(pausa.desde)}` : ""}
          {pausa.motivo ? ` · ${ETIQUETA_MOTIVO[pausa.motivo]}` : ""}
        </p>
      )}
      {t.etapa.estado === "pausada" && pausa === undefined && (
        <p className="aviso-atencion rounded-btn px-[0.6rem] py-[0.2rem] text-[1.1rem] font-semibold">Parada</p>
      )}
      {d.bobinas.get(t.etapa.id) && <p className="text-[1.15rem] font-semibold text-strong">{d.bobinas.get(t.etapa.id)}</p>}
      <BarraAvance avance={avance} />
      {restante && (
        <p className="text-[1.1rem] tabular-nums">
          Faltan <span className="font-bold text-strong">~{formatearMinutos(restante.minutos)}</span> a {n0.format(restante.ritmo)}{" "}
          {UNIDAD[restante.unidad]}/h {restante.real ? "(ritmo real)" : "(estimado)"}
        </p>
      )}
      {t.etapa.problema && (
        <p className="flex items-center gap-[0.4rem] truncate text-[1.1rem] font-semibold text-danger">
          <TriangleAlert className="h-[1.2rem] w-[1.2rem] shrink-0" aria-hidden="true" />
          Problema{t.etapa.problemaNota ? `: ${t.etapa.problemaNota}` : ""}
        </p>
      )}
    </div>
  );
}

/** Lo hecho contra lo pedido: barra en el verde de la marca sobre el tinte, con el numero al lado. */
function BarraAvance({ avance }: { avance: Avance | null }) {
  if (!avance) return null;
  const u = UNIDAD[avance.unidad];
  if (avance.fraccion === null) {
    return <p className="text-[1.1rem]">Lleva {n0.format(avance.hecho)} {u}</p>;
  }
  const ancho = Math.min(1, avance.fraccion) * 100;
  return (
    <div className="flex flex-col gap-[0.25rem]">
      <div className="h-[0.8rem] overflow-hidden rounded-full bg-tint" role="presentation">
        <div className="h-full rounded-full bg-brand" style={{ width: `${ancho}%` }} />
      </div>
      <p className="text-[1.1rem] tabular-nums">
        <span className="font-bold text-strong">{n0.format(avance.hecho)}</span> de {n0.format(avance.objetivo ?? 0)} {u} ·{" "}
        {pct.format(avance.fraccion)}
      </p>
    </div>
  );
}

const ESTILO_URGENCIA: Record<Urgencia, string> = {
  vencida: "font-bold text-danger",
  hoy: "aviso-atencion rounded-btn px-[0.5rem] font-bold",
  pronto: "font-semibold text-strong",
  normal: "",
};

function Entrega({ fecha, hoy }: { fecha: string; hoy: string }) {
  const u = urgenciaEntrega(fecha, hoy);
  const texto = u === "vencida" ? `Vencida ${diaMes(fecha)}` : u === "hoy" ? "Entrega hoy" : `Entrega ${diaMes(fecha)}`;
  return <span className={`shrink-0 whitespace-nowrap text-[1.1rem] tabular-nums ${ESTILO_URGENCIA[u]}`}>{texto}</span>;
}

function RenglonParaHacer({ t, n, d, sector, hoy }: { t: TareaCola; n: number; d: DatosPantalla; sector: Sector; hoy: string }) {
  const sugerida = d.sugeridas.get(t.etapa.id);
  return (
    <li className="grid grid-cols-[2.2rem_minmax(0,1fr)_auto_auto] items-center gap-x-[0.9rem] border-b border-line py-[0.3rem] leading-tight">
      <span className="flex h-[2rem] w-[2rem] items-center justify-center rounded-full bg-tint text-[1.1rem] font-bold text-strong">{n}</span>
      <div className="min-w-0">
        <p className="truncate text-[1.3rem] text-strong">
          {esUrgente(t.orden.datos) && <MarcaUrgente />} <span className="font-extrabold">OT {t.orden.numero}</span> ·{" "}
          <span className="font-semibold">{t.cliente}</span>
          {t.etapa.problema && <TriangleAlert className="ml-[0.4rem] inline h-[1.2rem] w-[1.2rem] text-danger" aria-label="Tiene un problema marcado" />}
        </p>
        <p className="truncate text-[1rem]">
          {t.orden.trabajo}
          {sugerida && <span className="font-semibold text-strong"> · {sugerida}</span>}
        </p>
      </div>
      <span className="whitespace-nowrap text-[1.25rem] font-bold text-brand">{datoClaveSector(t.orden.datos, t.orden.calculo, sector)}</span>
      <Entrega fecha={t.orden.fechaEntrega} hoy={hoy} />
    </li>
  );
}

function RenglonDespues({ t, d, hoy }: { t: TareaCola; d: DatosPantalla; hoy: string }) {
  const falta = d.esperan.get(t.etapa.id);
  return (
    <li className="flex flex-col border-b border-line py-[0.3rem] leading-tight">
      <div className="flex items-baseline justify-between gap-[0.6rem]">
        <p className="truncate text-[1.2rem] text-strong">
          {esUrgente(t.orden.datos) && <MarcaUrgente />} <span className="font-extrabold">OT {t.orden.numero}</span> · {t.cliente}
        </p>
        <Entrega fecha={t.orden.fechaEntrega} hoy={hoy} />
      </div>
      {(falta || d.sugeridas.has(t.etapa.id)) && (
        <p className="truncate text-[1rem]">
          {falta && `Falta ${ETIQUETA_SECTOR[falta.sector].toLowerCase()}: ${ETIQUETA_ESTADO_ETAPA[falta.estado].toLowerCase()}`}
          {falta && d.sugeridas.has(t.etapa.id) && " · "}
          {d.sugeridas.has(t.etapa.id) && <span className="font-semibold text-strong">{d.sugeridas.get(t.etapa.id)}</span>}
        </p>
      )}
    </li>
  );
}
