import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { cantidadVencidas } from "@/lib/conciliar-datos";
import { fechaIso } from "@/lib/ot/formato";
import { columnasDe, DIAS_FINALIZADAS, ETIQUETA_TABLERO, TABLEROS, type Tablero } from "@/lib/tablero-ot";
import { cantidadesPorTablero, tarjetasDeTablero } from "@/lib/tablero-ot-datos";
import { AutoRefresh } from "@/app/produccion/AutoRefresh";
import { KanbanOt } from "./KanbanOt";

export default function TableroPage({ searchParams }: PageProps<"/tablero">) {
  return (
    <AppShell active="/tablero" title="Tablero de OT">
      <Suspense fallback={<p className="text-sm">Cargando el tablero…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/tablero">["searchParams"] }) {
  const usuario = await requerirPermiso("ordenes.ver");
  await connection();
  const sp = await searchParams;
  const tablero: Tablero = typeof sp.t === "string" && (TABLEROS as readonly string[]).includes(sp.t) ? (sp.t as Tablero) : "extrusion";
  const ahora = new Date();
  const puedeEditar = tienePermiso(usuario, "ordenes.editar");
  const [tarjetas, cantidades, vencidas] = await Promise.all([
    tarjetasDeTablero(tablero, ahora),
    cantidadesPorTablero(ahora),
    puedeEditar ? cantidadVencidas(fechaIso(ahora)) : 0,
  ]);
  const puedeMover =
    tablero === "administracion"
      ? tienePermiso(usuario, "ordenes.editar", "facturacion")
      : tienePermiso(usuario, "ordenes.editar", "produccion.control");

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <AutoRefresh segundos={60} />
      <nav className="flex flex-wrap gap-2" aria-label="Tableros">
        {TABLEROS.map((t) => (
          <Link
            key={t}
            href={`/tablero?t=${t}`}
            aria-current={t === tablero ? "page" : undefined}
            className={`rounded-btn border px-4 py-2 text-sm font-semibold ${
              t === tablero ? "border-brand bg-brand text-white" : "border-line bg-surface text-foreground hover:text-brand"
            }`}
          >
            {ETIQUETA_TABLERO[t]} <span className={t === tablero ? "text-white/80" : "text-foreground/60"}>{cantidades[t]}</span>
          </Link>
        ))}
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 self-center text-sm md:ml-auto">
          {vencidas > 0 && (
            <Link href="/ordenes/conciliar" className="font-semibold text-danger hover:underline">
              Revisar vencidas ({vencidas})
            </Link>
          )}
          <Link href="/ordenes/asana" className="text-foreground/70 hover:text-brand hover:underline">
            Sincronización con Asana
          </Link>
        </span>
      </nav>
      <p className="text-sm text-foreground/70">
        {tablero === "administracion"
          ? `OT terminadas. ${puedeMover ? "Arrastrá cada tarjeta (o usá «Mover a») cuando se factura, se programa la entrega o se despacha. " : ""}Finalizado muestra las de los últimos ${DIAS_FINALIZADAS} días.`
          : `${tablero === "extrusion" ? "La columna sale de la OT (material, color del film y ancho)" : "La columna sale de la OT"}${puedeMover ? "; arrastrá una tarjeta para cambiarla" : ""}. Cuando la tablet termina la etapa, la OT pasa sola al tablero del sector siguiente.${tablero === "extrusion" ? " «Pendiente revisión» son las que todavía no pasaron a producción." : ""}`}
      </p>
      <KanbanOt
        key={tablero}
        tablero={tablero}
        columnas={columnasDe(tablero)}
        tarjetas={tarjetas}
        puedeMover={puedeMover}
        hoy={fechaIso(ahora)}
      />
    </div>
  );
}
