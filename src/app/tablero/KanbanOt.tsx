"use client";

import Link from "next/link";
import { useState, useTransition, type DragEvent } from "react";
import { Search, Siren, TriangleAlert } from "lucide-react";
import { fechaCorta } from "@/lib/ot/formato";
import { ETIQUETA_ESTADO_ETAPA } from "@/lib/ot/opciones";
import { urgenciaEntrega } from "@/lib/pantalla";
import { COLUMNAS_DE_ESTADO, coincideBusqueda, sePuedeArrastrarDesde, type Columna, type Tablero } from "@/lib/tablero-ot";
import type { TarjetaOt } from "@/lib/tablero-ot-datos";
import { moverOtAdmin, moverOtTablero } from "./actions";

/**
 * Tablero kanban de un sector o de Administracion. Buscar y filtrar es en el
 * navegador (no recarga). Las tarjetas se arrastran a otra columna del mismo
 * tablero (salvo a las que salen del estado de la OT: pendiente y en pausa); en
 * una tablet, donde arrastrar no anda, cada tarjeta tiene «Mover a».
 */
export function KanbanOt({
  tablero,
  columnas,
  tarjetas,
  puedeMover,
  hoy,
}: {
  tablero: Tablero;
  columnas: Columna[];
  tarjetas: TarjetaOt[];
  puedeMover: boolean;
  hoy: string;
}) {
  const [busqueda, setBusqueda] = useState("");
  const [soloUrgentes, setSoloUrgentes] = useState(false);
  const [ocultarVacias, setOcultarVacias] = useState(false);
  // Movidas que todavia no volvieron del servidor: la tarjeta ya se ve en su columna nueva.
  const [movidas, setMovidas] = useState<Record<number, string>>({});
  const [arrastrando, setArrastrando] = useState<number | null>(null);
  const [sobre, setSobre] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const visibles = tarjetas
    .map((t) => (movidas[t.id] ? { ...t, columna: movidas[t.id] } : t))
    .filter((t) => (!soloUrgentes || t.urgente) && coincideBusqueda(busqueda, [t.numero, t.numeroCorto, t.cliente, t.descripcion]));
  const columnasVisibles = ocultarVacias ? columnas.filter((c) => visibles.some((t) => t.columna === c.id)) : columnas;

  const deEstado = (id: string) => tablero !== "administracion" && (COLUMNAS_DE_ESTADO as readonly string[]).includes(id);
  const elegibles = columnas.filter((c) => !deEstado(c.id));

  const mover = (t: TarjetaOt, destino: string) => {
    const previo = movidas[t.id] ?? t.columna;
    if (destino === previo) return;
    if (deEstado(destino)) {
      setError("«Pendiente revisión» y «En pausa» salen del estado de la OT: se pasa a producción desde la OT y se pausa en la tablet.");
      return;
    }
    setError(null);
    setMovidas((m) => ({ ...m, [t.id]: destino }));
    startTransition(async () => {
      const r =
        tablero === "administracion"
          ? await moverOtAdmin(t.id, destino, previo)
          : // La eleccion previa: la que vio al cargar, o la de una movida anterior todavia sin recargar.
            await moverOtTablero(t.id, tablero, destino, previo, movidas[t.id] !== undefined ? (movidas[t.id] === t.automatica ? null : movidas[t.id]) : t.manual, t.automatica);
      if (r?.error) {
        setError(r.error);
        setMovidas((m) => {
          const resto = { ...m };
          delete resto[t.id];
          return resto;
        });
      }
    });
  };

  const alSoltar = (e: DragEvent<HTMLElement>, columna: string) => {
    e.preventDefault();
    setSobre(null);
    const t = tarjetas.find((x) => x.id === arrastrando);
    setArrastrando(null);
    if (t) mover(t, columna);
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="relative">
          <span className="sr-only">Buscar</span>
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-foreground/50" aria-hidden="true" />
          <input
            type="search"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar OT, cliente o bolsa…"
            className="input w-72"
            style={{ paddingLeft: "2.25rem" }}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={soloUrgentes} onChange={(e) => setSoloUrgentes(e.target.checked)} /> Solo urgentes
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={ocultarVacias} onChange={(e) => setOcultarVacias(e.target.checked)} /> Ocultar columnas vacías
        </label>
        <span className="text-sm text-foreground/60">
          {visibles.length} OT
        </span>
      </div>
      {error && <p className="aviso-error rounded-btn px-3 py-2 text-sm">{error}</p>}

      <div className="flex min-w-0 gap-3 overflow-x-auto pb-3">
        {columnasVisibles.map((c) => {
          const enColumna = visibles.filter((t) => t.columna === c.id);
          const recibe = puedeMover && !deEstado(c.id);
          return (
            <section
              key={c.id}
              aria-label={c.titulo}
              onDragOver={
                recibe
                  ? (e) => {
                      e.preventDefault();
                      setSobre(c.id);
                    }
                  : undefined
              }
              onDragLeave={recibe ? () => setSobre((s) => (s === c.id ? null : s)) : undefined}
              onDrop={recibe ? (e) => alSoltar(e, c.id) : undefined}
              className={`flex w-72 shrink-0 flex-col gap-2 rounded-btn border p-2 ${
                sobre === c.id ? "border-brand bg-tint" : "border-line bg-surface"
              }`}
            >
              <h2 className="flex items-baseline justify-between gap-2 px-1 pt-1 text-sm font-semibold text-strong">
                <span>{c.titulo}</span>
                <span className="text-xs font-normal text-foreground/60">{enColumna.length}</span>
              </h2>
              {enColumna.length === 0 && <p className="px-1 pb-2 text-xs text-foreground/50">Sin OT</p>}
              {enColumna.map((t) => (
                <TarjetaKanban
                  key={t.id}
                  t={t}
                  hoy={hoy}
                  tablero={tablero}
                  columnas={elegibles}
                  puedeMover={puedeMover && sePuedeArrastrarDesde(tablero, t.columna)}
                  arrastrando={arrastrando === t.id}
                  alArrastrar={() => setArrastrando(t.id)}
                  alSoltar={() => {
                    setArrastrando(null);
                    setSobre(null);
                  }}
                  alMover={(destino) => mover(t, destino)}
                />
              ))}
            </section>
          );
        })}
      </div>
    </div>
  );
}

const CLASE_ENTREGA = {
  vencida: "font-semibold text-danger",
  hoy: "aviso-atencion rounded px-1 font-semibold",
  pronto: "font-semibold text-strong",
  normal: "",
} as const;

const CLASE_ETAPA = {
  en_curso: "bg-brand text-white",
  pausada: "aviso-atencion",
  pendiente: "bg-tint text-brand",
  terminada: "bg-tint text-foreground/70",
} as const;

function TarjetaKanban({
  t,
  hoy,
  tablero,
  columnas,
  puedeMover,
  arrastrando,
  alArrastrar,
  alSoltar,
  alMover,
}: {
  t: TarjetaOt;
  hoy: string;
  tablero: Tablero;
  columnas: Columna[];
  puedeMover: boolean;
  arrastrando: boolean;
  alArrastrar: () => void;
  alSoltar: () => void;
  alMover: (destino: string) => void;
}) {
  const urgencia = urgenciaEntrega(t.fechaEntrega, hoy);
  return (
    <article
      draggable={puedeMover}
      onDragStart={
        puedeMover
          ? (e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(t.id));
              alArrastrar();
            }
          : undefined
      }
      onDragEnd={puedeMover ? alSoltar : undefined}
      className={`flex flex-col gap-1 rounded-btn border border-line bg-background p-3 text-sm shadow-sm ${
        puedeMover ? "cursor-grab active:cursor-grabbing" : ""
      } ${arrastrando ? "opacity-50" : ""} ${t.urgente ? "border-l-4 border-l-danger" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <Link href={`/ordenes/${t.id}`} className="font-bold text-strong hover:text-brand hover:underline" title={`OT ${t.numero}`}>
          {t.numeroCorto} {t.cliente}
        </Link>
        {t.urgente && (
          <span className="aviso-error inline-flex shrink-0 items-center gap-1 rounded px-1.5 text-xs font-bold">
            <Siren size={12} aria-hidden="true" /> URGENTE
          </span>
        )}
      </div>
      <p className="text-xs leading-snug">{t.descripcion}</p>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
        <span className={CLASE_ENTREGA[urgencia]}>
          {urgencia === "vencida" ? "Vencida" : "Entrega"} {fechaCorta(t.fechaEntrega)}
        </span>
        {t.etapa && tablero !== "administracion" && (
          <span className={`rounded px-1.5 font-semibold ${CLASE_ETAPA[t.etapa.estado]}`}>
            {t.etapa.estado === "pendiente" ? "Para hacer" : ETIQUETA_ESTADO_ETAPA[t.etapa.estado]}
          </span>
        )}
      </div>
      {t.etapa && (t.etapa.maquina || t.etapa.operario) && (
        <p className="text-xs text-foreground/70">{[t.etapa.maquina, t.etapa.operario].filter(Boolean).join(" · ")}</p>
      )}
      {t.bobinas && <p className="text-xs font-semibold text-strong">{t.bobinas}</p>}
      {t.etapa?.problema && (
        <p className="flex items-center gap-1 text-xs font-semibold text-danger">
          <TriangleAlert size={12} aria-hidden="true" /> Problema avisado
        </p>
      )}
      {t.manual && t.columna === t.manual && (
        <p className="text-xs text-foreground/60" title="Se movió a mano. Volvé a soltarla en la columna automática para que la elija el sistema.">
          Movida a mano
        </p>
      )}
      {puedeMover && (
        <label className="mt-1 flex items-center gap-2 text-xs text-foreground/70">
          Mover a
          <select
            value={t.columna}
            onChange={(e) => alMover(e.target.value)}
            className="input min-w-0 flex-1 py-1 text-xs"
            aria-label={`Mover la OT ${t.numeroCorto} a otra columna`}
          >
            {columnas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.titulo}
                {tablero !== "administracion" && c.id === t.automatica ? " (automática)" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
    </article>
  );
}
