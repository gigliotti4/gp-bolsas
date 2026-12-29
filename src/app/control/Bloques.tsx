import type { Maquina } from "@/db/schema";
import { cierreDelDia, textoCierre, type Cierre, type Plan } from "@/lib/calendario";
import { DIAS_SEMANA_DEFECTO } from "@/lib/maquinas";
import { formatearMinutos } from "@/lib/ot/formato";
import { ETIQUETA_SECTOR, SECTORES, UNIDADES_POR_SECTOR, type Sector, type UnidadProducido } from "@/lib/ot/opciones";
import { ETIQUETA_MOTIVO } from "@/lib/ot/tramos";
import {
  claveDe,
  esDiaHabil,
  horasDisponibles,
  metaEntre,
  porHora,
  unidadesConDatos,
  type AvanceMeta,
  type Cantidades,
  type Rango,
  type ResumenTablero,
} from "@/lib/tablero";

const n0 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });
const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });
const CORTA: Record<UnidadProducido, string> = { kg: "kg", m: "m", unidades: "u." };
const TH = "px-3 py-2";
const TD = "px-3 py-2";

/** Nombre de la fila sin maquina: en extrusion, lo que hizo un tercero. */
const sinMaquina = (s: Sector) => (s === "extrusion" ? "Fuera de planta" : "Sin máquina");

/** Columnas de un sector: sus maquinas activas (o con datos) y, si hubo, la de sin maquina. */
function columnasDe(sector: Sector, maquinas: readonly Maquina[], resumen: ResumenTablero) {
  const cols = maquinas
    .filter((m) => m.sector === sector && (m.activa || resumen.porMaquina.has(claveDe(sector, m.id))))
    .map((m) => ({ clave: claveDe(sector, m.id), nombre: m.nombre, maquina: m as Maquina | null }));
  if (resumen.porMaquina.has(claveDe(sector, null))) cols.push({ clave: claveDe(sector, null), nombre: sinMaquina(sector), maquina: null });
  return cols;
}

function Medidor({ valor, total, marca, etiqueta }: { valor: number; total: number; marca: number | null; etiqueta: string }) {
  const ancho = Math.min(100, (valor / total) * 100);
  const enMarca = marca !== null && marca > 0 ? Math.min(100, (marca / total) * 100) : null;
  return (
    <div className="relative pb-5 pt-1">
      <div
        role="meter"
        aria-label={etiqueta}
        aria-valuemin={0}
        aria-valuemax={Math.round(total)}
        aria-valuenow={Math.round(valor)}
        className="h-3 w-full overflow-hidden rounded-full bg-tint ring-1 ring-line"
      >
        <div className="h-full rounded-full bg-brand" style={{ width: `${ancho}%` }} />
      </div>
      {enMarca !== null && (
        <div
          className={`absolute top-0 flex flex-col ${enMarca > 85 ? "-translate-x-full items-end" : enMarca < 15 ? "items-start" : "-translate-x-1/2 items-center"}`}
          style={{ left: `${enMarca}%` }}
        >
          <div className="h-5 w-0.5 bg-strong ring-1 ring-surface" />
          <span className="whitespace-nowrap text-xs">meta hasta ayer</span>
        </div>
      )}
    </div>
  );
}

/** Sin cargas no hay dato: no es lo mismo que haber hecho 0. */
const SIN_DATOS = "Sin datos registrados";

/** Lo que se lleva extruido en maquinas propias contra la meta del mes. */
export function MetaExtrusion({
  avance,
  conDatos,
  sinMeta,
  futuro,
  terceros,
  conRitmo,
}: {
  avance: AvanceMeta;
  /** Hay al menos una carga de extrusion en planta. */
  conDatos: boolean;
  /** Por que el dia no tiene meta (feriado). */
  sinMeta: string | null;
  futuro: boolean;
  terceros: number;
  /** Decir cuanto hace falta por dia (no en el año: los meses sin cargas lo distorsionan). */
  conRitmo: boolean;
}) {
  const { meta, hecho } = avance;
  const avisos: string[] = [];
  if (futuro) avisos.push("Este período todavía no empezó.");
  else if (meta === 0) avisos.push(sinMeta ?? "Sin meta: se reparte entre los días hábiles de lunes a viernes.");
  else if (!conDatos) avisos.push(`La meta es de ${n0.format(meta)} kg. No hay cargas de extrusión de la tablet en este período, así que no se compara.`);
  else if (hecho >= meta) avisos.push("Meta cumplida.");
  else if (!avance.enCurso) avisos.push(`Faltaron ${n0.format(meta - hecho)} kg para la meta.`);
  else {
    if (avance.metaALaFecha !== null && avance.metaALaFecha > 0) {
      const dif = hecho - avance.metaALaFecha;
      avisos.push(
        `Va ${n0.format(Math.abs(dif))} kg ${dif >= 0 ? "por encima" : "abajo"} de lo que pide la meta hasta ayer (${n0.format(avance.metaALaFecha)} kg).`,
      );
    }
    if (conRitmo && avance.porDiaNecesario !== null) {
      avisos.push(
        `Para llegar hacen falta ${n0.format(avance.porDiaNecesario)} kg por día hábil en ${avance.diasRestantes === 1 ? "el día que queda" : `los ${avance.diasRestantes} días que quedan`}, contando hoy.`,
      );
    }
  }
  if (terceros > 0) avisos.push(`Además se extruyeron ${n0.format(terceros)} kg fuera de planta, que no cuentan para la meta.`);

  return (
    <section aria-labelledby="meta-titulo" className="flex flex-col gap-3 rounded-btn border border-line bg-surface p-5">
      <h2 id="meta-titulo" className="text-xs font-semibold uppercase tracking-wide text-foreground/70">
        Extrusión en planta
      </h2>
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {conDatos ? (
          <span className="text-5xl font-bold text-strong">{n0.format(hecho)} kg</span>
        ) : (
          <span className="text-2xl font-bold text-foreground/70">{SIN_DATOS}</span>
        )}
        {conDatos && meta > 0 && (
          <span>
            de {n0.format(meta)} kg de meta · {n0.format((hecho / meta) * 100)} %
          </span>
        )}
      </p>
      {conDatos && meta > 0 && <Medidor valor={hecho} total={meta} marca={avance.metaALaFecha} etiqueta="Extrusión contra la meta" />}
      <ul className="flex flex-col gap-1 text-sm">
        {avisos.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </section>
  );
}

/** `valor` null: nadie cargo nada. */
function Indicador({ titulo, valor, detalle }: { titulo: string; valor: string | null; detalle: string }) {
  return (
    <div className="flex flex-col gap-1 rounded-btn border border-line bg-surface p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">{titulo}</p>
      {valor === null ? <p className="py-1 font-bold text-foreground/70">{SIN_DATOS}</p> : <p className="text-2xl font-bold text-strong">{valor}</p>}
      <p className="text-xs">{detalle}</p>
    </div>
  );
}

/** Impresion, confeccion, scrap y paradas del periodo. */
export function Indicadores({ resumen }: { resumen: ResumenTablero }) {
  const { extrusion: ext, impresion: imp, confeccion: conf } = resumen.porSector;
  const scrap = ext.scrap + imp.scrap + conf.scrap;
  const pctExt = ext.producido.kg + ext.scrap > 0 ? (ext.scrap / (ext.producido.kg + ext.scrap)) * 100 : null;
  let paradas = 0;
  let minParadas = 0;
  for (const s of resumen.paradasPorMotivo.values()) {
    for (const x of Object.values(s)) {
      paradas += x.cantidad;
      minParadas += x.minutos;
    }
  }
  const hayCargas = ext.cargas + imp.cargas + conf.cargas > 0;
  const huboTrabajo = hayCargas || ext.minutos + imp.minutos + conf.minutos > 0 || paradas > 0;
  /** Sin cargas pero con la maquina andando: lo producido se carga al parar. */
  const sinCarga = (c: Cantidades) => (c.minutos > 0 ? "hay trabajo sin cargar todavía" : "sin cargas de la tablet");
  const enKg = (c: Cantidades, nombre: string) => (c.producido.kg > 0 ? `y ${n0.format(c.producido.kg)} kg cargados en kg` : nombre);
  return (
    <div className="grid grid-cols-2 gap-3">
      <Indicador titulo="Impresión" valor={imp.cargas > 0 ? `${n0.format(imp.producido.m)} m` : null} detalle={imp.cargas > 0 ? enKg(imp, "metros impresos") : sinCarga(imp)} />
      <Indicador titulo="Confección" valor={conf.cargas > 0 ? `${n0.format(conf.producido.unidades)} u.` : null} detalle={conf.cargas > 0 ? enKg(conf, "unidades confeccionadas") : sinCarga(conf)} />
      <Indicador
        titulo="Scrap"
        valor={hayCargas ? `${n1.format(scrap)} kg` : null}
        detalle={pctExt !== null ? `en extrusión, ${n1.format(pctExt)} % de lo extruido` : "en los tres sectores"}
      />
      <Indicador
        titulo="Paradas"
        valor={huboTrabajo ? n0.format(paradas) : null}
        detalle={minParadas > 0 ? `${formatearMinutos(minParadas)} con la máquina parada` : huboTrabajo ? "sin paradas con motivo" : "sin cargas de la tablet"}
      />
    </div>
  );
}

/** Tope redondo para el eje: 1, 2, 2,5 o 5 por una potencia de 10. */
function topeRedondo(x: number): number {
  if (x <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(x));
  return [1, 2, 2.5, 5, 10].map((f) => f * mag).find((v) => v >= x) ?? 10 * mag;
}

/** Barras de lo extruido en planta por dia (o por mes en el año), con la meta de cada uno. */
export function ColumnasExtrusion({ rango, medido, resumen, plan }: { rango: Rango; medido: Rango; resumen: ResumenTablero; plan: Plan }) {
  const porMes = rango.periodo === "anio";
  const filas = rango.partes.map((p, i) => ({
    p,
    valor: resumen.extrusionPorParte.get(p.clave) ?? 0,
    meta: metaEntre(medido.partes[i].desde, medido.partes[i].hasta, plan),
    cierre: porMes ? null : cierreDelDia(plan.cierres, p.desde),
  }));
  if (resumen.extrusionCargas === 0) return null;
  const tope = topeRedondo(Math.max(...filas.map((f) => Math.max(f.valor, f.meta))));
  const alto = (v: number) => `${(v / tope) * 100}%`;
  const etiqueta = (f: (typeof filas)[number]) =>
    porMes ? f.p.etiqueta.slice(0, 3) : rango.periodo === "semana" ? f.p.etiqueta : String(Number(f.p.desde.slice(8)));
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-strong">Extrusión en planta por {porMes ? "mes" : "día"}</span>
        <span className="flex items-center gap-4 text-xs">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-sm bg-brand" aria-hidden />
            kg extruidos
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 bg-strong" aria-hidden />
            meta
          </span>
        </span>
      </figcaption>
      <div className="flex gap-2">
        <div className="flex h-48 w-14 flex-col justify-between text-right text-xs tabular-nums text-foreground/70" aria-hidden>
          <span className="-translate-y-1/2">{n0.format(tope)}</span>
          <span>{n0.format(tope / 2)}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="relative h-48 flex-1 border-b border-line">
          <div className="absolute inset-x-0 top-0 border-t border-line" aria-hidden />
          <div className="absolute inset-x-0 top-1/2 border-t border-line" aria-hidden />
          <ul className="absolute inset-0 flex items-end gap-0.5" aria-label={`Kg extruidos por ${porMes ? "mes" : "día"}; el detalle está en la tabla de abajo`}>
            {filas.map((f) => {
              const texto = `${f.p.etiqueta}: ${n0.format(f.valor)} kg${f.meta > 0 ? ` · meta ${n0.format(f.meta)} kg` : ""}${f.cierre ? ` · ${textoCierre(f.cierre)}` : ""}`;
              return (
                <li key={f.p.clave} title={texto} aria-label={texto} className="relative flex h-full flex-1 items-end hover:bg-tint">
                  {f.valor > 0 && <div className="w-full rounded-t bg-brand" style={{ height: alto(f.valor) }} />}
                  {f.meta > 0 && <div className="absolute inset-x-0 h-0.5 bg-strong ring-1 ring-surface" style={{ bottom: alto(f.meta) }} />}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      <div className="ml-16 flex gap-0.5 text-center text-[10px] text-foreground/70" aria-hidden>
        {filas.map((f) => (
          <span key={f.p.clave} className="flex-1 truncate">
            {etiqueta(f)}
          </span>
        ))}
      </div>
    </figure>
  );
}

function UsoBarra({ uso }: { uso: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="h-2 w-16 overflow-hidden rounded-full bg-tint ring-1 ring-line" aria-hidden>
        <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.min(100, uso * 100)}%` }} />
      </span>
      <span className="tabular-nums">{n0.format(uso * 100)} %</span>
    </span>
  );
}

function Producido({ c, unidad }: { c: Cantidades; unidad: UnidadProducido }) {
  if (c.cargas === 0) return <span className="text-foreground/60">{c.minutos > 0 ? "sin cargar" : "sin datos"}</span>;
  const [principal, ...otras] = unidadesConDatos(c, unidad);
  return (
    <>
      {n0.format(c.producido[principal])} {CORTA[principal]}
      {otras.map((u) => (
        <span key={u} className="block text-xs">
          y {n0.format(c.producido[u])} {CORTA[u]}
        </span>
      ))}
    </>
  );
}

/** Una tabla por sector: lo producido, las horas contra las disponibles, el scrap y las paradas de cada maquina. */
export function TablaMaquinas({
  sector,
  maquinas,
  resumen,
  rango,
  ahora,
  cierres,
}: {
  sector: Sector;
  maquinas: readonly Maquina[];
  resumen: ResumenTablero;
  rango: Rango;
  ahora: Date;
  cierres: readonly Cierre[];
}) {
  const unidad = UNIDADES_POR_SECTOR[sector][0];
  const filas = columnasDe(sector, maquinas, resumen).map((col) => ({
    ...col,
    c: resumen.porMaquina.get(col.clave),
    disponibles: col.maquina ? horasDisponibles(col.maquina, rango, ahora, cierres) : null,
  }));
  const total = resumen.porSector[sector];
  const propias = filas.filter((f) => f.maquina);
  const dispTotal = propias.reduce((s, f) => s + (f.disponibles ?? 0), 0);
  const minPropias = propias.reduce((s, f) => s + (f.c?.minutos ?? 0), 0);
  const conTotal = total.minutos > 0 || total.cargas > 0;
  const paradasTotal = filas.reduce((s, f) => s + (resumen.paradasPorMaquina.get(f.clave) ?? 0), 0);
  const ph = (c: Cantidades | undefined) => {
    const v = c ? porHora(c, unidad) : null;
    return v === null ? "—" : `${n1.format(v)} ${CORTA[unidad]}/h`;
  };

  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-base font-semibold uppercase tracking-wide text-foreground/70">{ETIQUETA_SECTOR[sector]}</h3>
      <div className="overflow-x-auto rounded-btn border border-line">
        <table className="w-full text-left text-sm">
          <thead className="bg-tint text-xs uppercase tracking-wide">
            <tr>
              <th className={TH}>Máquina</th>
              <th className={`${TH} text-right`}>Producido</th>
              <th className={`${TH} text-right`}>Por hora</th>
              <th className={`${TH} text-right`}>Trabajadas</th>
              <th className={`${TH} text-right`}>Disponibles</th>
              <th className={TH}>Uso</th>
              <th className={`${TH} text-right`}>Scrap</th>
              <th className={`${TH} text-right`}>Paradas</th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {filas.map((f) => (
              <tr key={f.clave} className="border-t border-line">
                <td className={`${TD} font-semibold text-strong`}>
                  {f.nombre}
                  {f.maquina?.principal && <span className="ml-2 text-xs font-normal text-brand">principal</span>}
                </td>
                <td className={`${TD} text-right`}>{f.c ? <Producido c={f.c} unidad={unidad} /> : "—"}</td>
                <td className={`${TD} text-right`}>{ph(f.c)}</td>
                <td className={`${TD} text-right`}>{f.c ? formatearMinutos(f.c.minutos) : <span className="text-foreground/60">sin datos</span>}</td>
                <td className={`${TD} text-right`}>{f.disponibles !== null ? `${n0.format(f.disponibles)} h` : "—"}</td>
                <td className={TD}>{f.c && f.disponibles ? <UsoBarra uso={f.c.minutos / 60 / f.disponibles} /> : "—"}</td>
                <td className={`${TD} text-right`}>{f.c?.cargas ? `${n1.format(f.c.scrap)} kg` : "—"}</td>
                <td className={`${TD} text-right`}>{resumen.paradasPorMaquina.get(f.clave) ?? (f.c ? 0 : "—")}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="tabular-nums">
            <tr className="border-t border-line bg-tint font-semibold text-strong">
              <td className={TD}>Total</td>
              <td className={`${TD} text-right`}>
                <Producido c={total} unidad={unidad} />
              </td>
              <td className={`${TD} text-right`}>{ph(total)}</td>
              <td className={`${TD} text-right`}>{conTotal ? formatearMinutos(total.minutos) : "—"}</td>
              <td className={`${TD} text-right`}>{n0.format(dispTotal)} h</td>
              <td className={TD}>{conTotal && dispTotal > 0 ? <UsoBarra uso={minPropias / 60 / dispTotal} /> : "—"}</td>
              <td className={`${TD} text-right`}>{total.cargas > 0 ? `${n1.format(total.scrap)} kg` : "—"}</td>
              <td className={`${TD} text-right`}>{conTotal || paradasTotal > 0 ? paradasTotal : "—"}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/** Lo producido por dia (o por mes) y por maquina, como las columnas del Excel "Detalle Mensual". */
export function TablaDetalle({ rango, maquinas, resumen, hoy, cierres }: { rango: Rango; maquinas: readonly Maquina[]; resumen: ResumenTablero; hoy: string; cierres: readonly Cierre[] }) {
  const grupos = SECTORES.map((s) => ({ sector: s, unidad: UNIDADES_POR_SECTOR[s][0], cols: columnasDe(s, maquinas, resumen) }));
  const valor = (parte: string, clave: string, u: UnidadProducido) => resumen.porParte.get(parte)?.get(clave)?.producido[u] ?? 0;
  const celda = (v: number) => (v > 0 ? n0.format(v) : "");
  const borde = "border-l border-line";

  return (
    <div className="overflow-x-auto rounded-btn border border-line">
      <table className="w-full text-right text-sm tabular-nums">
        <thead className="bg-tint text-xs">
          <tr className="uppercase tracking-wide">
            <th className={`${TH} text-left`} rowSpan={2}>
              {rango.periodo === "anio" ? "Mes" : "Día"}
            </th>
            {grupos.map((g) => (
              <th key={g.sector} colSpan={g.cols.length + 1} className={`${TH} ${borde} text-center`}>
                {ETIQUETA_SECTOR[g.sector]} ({CORTA[g.unidad]})
              </th>
            ))}
          </tr>
          <tr>
            {grupos.map((g) => [
              ...g.cols.map((c, i) => (
                <th key={c.clave} className={`${TH} font-normal ${i === 0 ? borde : ""}`}>
                  {c.nombre}
                </th>
              )),
              <th key={`${g.sector}-total`} className={`${TH} font-semibold ${g.cols.length === 0 ? borde : ""}`}>
                Total
              </th>,
            ])}
          </tr>
        </thead>
        <tbody>
          {rango.partes.map((p) => {
            const futuro = p.desde > hoy;
            const cierre = rango.periodo !== "anio" ? cierreDelDia(cierres, p.desde) : null;
            const noHabil = rango.periodo !== "anio" && (cierre !== null || !esDiaHabil(p.desde, DIAS_SEMANA_DEFECTO));
            return (
              <tr key={p.clave} className={`border-t border-line ${futuro ? "text-foreground/50" : ""}`}>
                <td className={`${TD} whitespace-nowrap text-left ${noHabil ? "text-foreground/50" : ""}`}>{p.etiqueta}
                  {cierre && <span className="ml-2 text-xs">{textoCierre(cierre)}</span>}
                </td>
                {grupos.map((g) => [
                  ...g.cols.map((c, i) => (
                    <td key={c.clave} className={`${TD} ${i === 0 ? borde : ""}`}>
                      {celda(valor(p.clave, c.clave, g.unidad))}
                    </td>
                  )),
                  <td key={`${g.sector}-total`} className={`${TD} font-semibold text-strong ${g.cols.length === 0 ? borde : ""}`}>
                    {celda(g.cols.reduce((s, c) => s + valor(p.clave, c.clave, g.unidad), 0))}
                  </td>,
                ])}
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-line bg-tint font-semibold text-strong">
            <td className={`${TD} text-left`}>Total</td>
            {grupos.map((g) => [
              ...g.cols.map((c, i) => (
                <td key={c.clave} className={`${TD} ${i === 0 ? borde : ""}`}>
                  {celda(resumen.porMaquina.get(c.clave)?.producido[g.unidad] ?? 0)}
                </td>
              )),
              <td key={`${g.sector}-total`} className={`${TD} ${g.cols.length === 0 ? borde : ""}`}>
                {celda(resumen.porSector[g.sector].producido[g.unidad])}
              </td>,
            ])}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

/** Cuantas veces y cuanto tiempo se paro cada sector por cada motivo. */
export function TablaParadas({ resumen }: { resumen: ResumenTablero }) {
  const filas = [...resumen.paradasPorMotivo.entries()]
    .map(([motivo, s]) => ({
      motivo,
      s,
      cantidad: SECTORES.reduce((n, x) => n + s[x].cantidad, 0),
      minutos: SECTORES.reduce((n, x) => n + s[x].minutos, 0),
    }))
    .sort((a, b) => b.minutos - a.minutos || b.cantidad - a.cantidad);
  if (filas.length === 0) return <p className="rounded-btn border border-line p-4 text-sm">No hubo paradas con motivo en este período.</p>;
  const texto = (cantidad: number, minutos: number) =>
    [cantidad > 0 ? `${cantidad} ${cantidad === 1 ? "vez" : "veces"}` : null, minutos > 0 ? formatearMinutos(minutos) : null]
      .filter(Boolean)
      .join(" · ") || "—";
  return (
    <div className="overflow-x-auto rounded-btn border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-tint text-xs uppercase tracking-wide">
          <tr>
            <th className={TH}>Motivo</th>
            {SECTORES.map((s) => (
              <th key={s} className={`${TH} text-right`}>
                {ETIQUETA_SECTOR[s]}
              </th>
            ))}
            <th className={`${TH} text-right`}>Total</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {filas.map((f) => (
            <tr key={f.motivo} className="border-t border-line">
              <td className={`${TD} font-semibold text-strong`}>{ETIQUETA_MOTIVO[f.motivo]}</td>
              {SECTORES.map((s) => (
                <td key={s} className={`${TD} text-right`}>
                  {texto(f.s[s].cantidad, f.s[s].minutos)}
                </td>
              ))}
              <td className={`${TD} text-right font-semibold text-strong`}>{texto(f.cantidad, f.minutos)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Horas trabajadas y lo producido por cada persona de planta. */
export function TablaPersonas({ resumen, nombres }: { resumen: ResumenTablero; nombres: ReadonlyMap<number, string> }) {
  const filas = [...resumen.porPersona.entries()]
    .map(([clave, c]) => {
      const [sector, id] = clave.split(":") as [Sector, string];
      return { clave, sector, nombre: id === "-" ? "Sin dato" : (nombres.get(Number(id)) ?? "—"), c };
    })
    .sort((a, b) => SECTORES.indexOf(a.sector) - SECTORES.indexOf(b.sector) || b.c.minutos - a.c.minutos);
  if (filas.length === 0) return <p className="rounded-btn border border-line p-4 text-sm">Nadie cargó trabajo en este período.</p>;
  return (
    <div className="overflow-x-auto rounded-btn border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-tint text-xs uppercase tracking-wide">
          <tr>
            <th className={TH}>Persona</th>
            <th className={TH}>Sector</th>
            <th className={`${TH} text-right`}>Trabajadas</th>
            <th className={`${TH} text-right`}>Producido</th>
            <th className={`${TH} text-right`}>Por hora</th>
            <th className={`${TH} text-right`}>Scrap</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {filas.map((f) => {
            const unidad = UNIDADES_POR_SECTOR[f.sector][0];
            const ph = porHora(f.c, unidad);
            return (
              <tr key={f.clave} className="border-t border-line">
                <td className={`${TD} font-semibold text-strong`}>{f.nombre}</td>
                <td className={TD}>{ETIQUETA_SECTOR[f.sector]}</td>
                <td className={`${TD} text-right`}>{formatearMinutos(f.c.minutos)}</td>
                <td className={`${TD} text-right`}>
                  <Producido c={f.c} unidad={unidad} />
                </td>
                <td className={`${TD} text-right`}>{ph === null ? "—" : `${n1.format(ph)} ${CORTA[unidad]}/h`}</td>
                <td className={`${TD} text-right`}>{f.c.cargas > 0 ? `${n1.format(f.c.scrap)} kg` : "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
