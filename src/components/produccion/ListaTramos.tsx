import Link from "next/link";
import { marcaHora } from "@/lib/ot/etapas";
import { formatearMinutos } from "@/lib/ot/formato";
import { ETIQUETA_SECTOR, ETIQUETA_UNIDAD, UNIDADES_POR_SECTOR } from "@/lib/ot/opciones";
import { ETIQUETA_MOTIVO, minutosTramo } from "@/lib/ot/tramos";
import type { TramoConNombres } from "@/lib/tramos-datos";
import { AccionesCarga } from "./AccionesCarga";

const n1 = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 1 });

function comoTermino(t: TramoConNombres): string {
  if (t.fin === null) return "En marcha";
  switch (t.cierre) {
    case "parada":
      return t.motivo ? `Parada: ${ETIQUETA_MOTIVO[t.motivo].toLowerCase()}` : "Parada";
    case "turno":
      return "Cambio de turno";
    case "fin":
      return "Terminó";
    default:
      return "—";
  }
}

/**
 * Tramos de trabajo (cada arranque y parada de la maquina) con lo cargado en
 * cada uno. Con `conSector` agrega la columna del sector (detalle de la OT) y
 * con `conOt`, la de la OT (tablero de control).
 */
export function ListaTramos({
  tramos,
  ahora,
  conSector = false,
  conOt = false,
  grande = false,
  borrable = false,
  conBobinas,
}: {
  tramos: TramoConNombres[];
  ahora: Date;
  conSector?: boolean;
  conOt?: boolean;
  grande?: boolean;
  /** Muestra editar y borrar la carga de cada tramo cerrado (supervisores). */
  borrable?: boolean;
  /** Tramos cuyo producido sale de sus bobinas (`tramosConBobinas`): se corrige la bobina, aca solo el scrap. */
  conBobinas?: Set<number>;
}) {
  if (tramos.length === 0) return null;
  return (
    <div className="overflow-x-auto">
      <table className={`w-full ${grande ? "text-base" : "text-sm"}`}>
        <thead>
          <tr className="border-b border-line text-left text-foreground/70">
            {conOt && <th className="py-1 pr-3 font-semibold">OT</th>}
            {conSector && <th className="py-1 pr-3 font-semibold">Sector</th>}
            <th className="py-1 pr-3 font-semibold">Desde</th>
            <th className="py-1 pr-3 font-semibold">Hasta</th>
            <th className="py-1 pr-3 text-right font-semibold">Tiempo</th>
            <th className="py-1 pr-3 font-semibold">Máquina</th>
            <th className="py-1 pr-3 font-semibold">Quién</th>
            <th className="py-1 pr-3 text-right font-semibold">Producido</th>
            <th className="py-1 pr-3 text-right font-semibold">Scrap</th>
            <th className="py-1 font-semibold">Cómo terminó</th>
            {borrable && <th className="py-1" aria-label="Acciones" />}
          </tr>
        </thead>
        <tbody>
          {tramos.map((t) => (
            <tr key={t.id} className="border-b border-line align-top">
              {conOt && (
                <td className="py-1 pr-3 whitespace-nowrap">
                  <Link href={`/ordenes/${t.ordenId}`} className="font-semibold text-brand hover:underline">
                    {t.numeroOt}
                  </Link>
                </td>
              )}
              {conSector && <td className="py-1 pr-3">{ETIQUETA_SECTOR[t.sector]}</td>}
              <td className="py-1 pr-3 whitespace-nowrap">{marcaHora(t.inicio)}</td>
              <td className="py-1 pr-3 whitespace-nowrap">{t.fin ? marcaHora(t.fin) : "—"}</td>
              <td className="py-1 pr-3 text-right whitespace-nowrap">{formatearMinutos(minutosTramo(t, ahora))}</td>
              <td className="py-1 pr-3">{t.maquina ?? "—"}</td>
              <td className="py-1 pr-3">{t.operario ?? "—"}</td>
              <td className="py-1 pr-3 text-right whitespace-nowrap">
                {t.producido !== null && t.unidad ? `${n1.format(t.producido)} ${ETIQUETA_UNIDAD[t.unidad]}` : "—"}
              </td>
              <td className="py-1 pr-3 text-right whitespace-nowrap">{t.scrap !== null ? `${n1.format(t.scrap)} kg` : "—"}</td>
              <td className="py-1">
                <span className={t.fin === null ? "font-semibold text-brand" : undefined}>{comoTermino(t)}</span>
                {t.nota && <span className="block text-xs text-foreground/70">{t.nota}</span>}
              </td>
              {borrable && (
                <td className="py-1 pl-2 text-right">
                  {t.fin !== null && (
                    <AccionesCarga
                      tramoId={t.id}
                      producido={t.producido}
                      scrap={t.scrap}
                      porBobinas={conBobinas?.has(t.id) ?? false}
                      unidad={ETIQUETA_UNIDAD[t.unidad ?? UNIDADES_POR_SECTOR[t.sector][0]]}
                      texto={`${t.producido !== null && t.unidad ? `${n1.format(t.producido)} ${ETIQUETA_UNIDAD[t.unidad]}` : "sin producido"}, scrap ${n1.format(t.scrap ?? 0)} kg`}
                    />
                  )}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
