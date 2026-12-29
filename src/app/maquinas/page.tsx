import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import Link from "next/link";
import { requerirPermiso } from "@/lib/auth";
import { listarMaquinas, listarOperarios } from "@/lib/maquinas-datos";
import { metaVigente } from "@/lib/calendario";
import { planDeControl } from "@/lib/calendario-datos";
import { fechaIso, ZONA_HORARIA } from "@/lib/ot/formato";
import { listarPantallas } from "@/lib/pantallas-datos";
import { ETIQUETA_SECTOR, SECTORES } from "@/lib/ot/opciones";
import { ListaCierres, MedicionForm, MetaForm, NuevoCierreForm } from "./Calendario";
import { FilaMaquina, NuevaMaquinaForm } from "./MaquinaForms";
import { FilaPantalla, NuevaPantallaForm, type PantallaFila } from "./Pantallas";

export default function MaquinasPage() {
  return (
    <AppShell active="/maquinas" title="Máquinas y personal" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando máquinas…</p>}>
        <Contenido />
      </Suspense>
    </AppShell>
  );
}

const TH = "px-3 py-3";

const fechaHora = new Intl.DateTimeFormat("es-AR", {
  timeZone: ZONA_HORARIA,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});
/** La tele pide la pantalla cada 30 s y el acceso se anota cada 5 min: 10 min sin noticias es que se apago o perdio conexion. */
const CONECTADA_MS = 10 * 60_000;

async function Contenido() {
  const u = await requerirPermiso("produccion.control");
  const [maquinas, personal, teles, plan] = await Promise.all([listarMaquinas(), listarOperarios(), listarPantallas(), planDeControl()]);
  const activos = personal.filter((o) => o.activo).length;
  const ahora = new Date();
  const hoy = fechaIso(ahora);
  const proximos = plan.cierres.filter((c) => c.hasta >= hoy);
  const pasados = plan.cierres.filter((c) => c.hasta < hoy).reverse();
  const filasPantallas: PantallaFila[] = teles.map((p) => {
    const conectada = p.ultimoAccesoEn !== null && ahora.getTime() - p.ultimoAccesoEn.getTime() < CONECTADA_MS;
    return {
      id: p.id,
      nombre: p.nombre,
      sector: p.sector,
      codigo: p.codigo,
      conectada,
      conexion: conectada ? "Conectada" : p.ultimoAccesoEn ? `Última vez ${fechaHora.format(p.ultimoAccesoEn)}` : "Nunca se conectó",
    };
  });

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Máquinas</h2>
        <p className="max-w-3xl text-sm">
          La tablet pide la máquina al iniciar cada etapa; en extrusión propone la que figura en la OT. Las horas por día y
          los días por semana son la base para medir cuánto trabajó cada máquina. La principal es la mejor del sector. Una
          máquina que ya no se usa se desactiva: no se borra, para no perder en qué máquina se hizo cada trabajo.
        </p>
        {SECTORES.map((s) => {
          const delSector = maquinas.filter((m) => m.sector === s);
          if (delSector.length === 0) return null;
          return (
            <div key={s} className="flex flex-col gap-2">
              <h3 className="text-base font-semibold uppercase tracking-wide text-foreground/70">{ETIQUETA_SECTOR[s]}</h3>
              <div className="overflow-x-auto rounded-btn border border-line">
                <table className="w-full text-left text-sm">
                  <thead className="bg-tint text-xs uppercase tracking-wide">
                    <tr>
                      <th className={TH}>Nombre</th>
                      <th className={TH}>Nº en la OT</th>
                      <th className={TH}>Horas por día</th>
                      <th className={TH}>Días por semana</th>
                      <th className={`${TH} text-right`}>Horas por semana</th>
                      <th className={`${TH} text-center`}>Principal</th>
                      <th className={`${TH} text-center`}>Activa</th>
                      <th className={TH} />
                    </tr>
                  </thead>
                  <tbody>
                    {delSector.map((m) => (
                      <FilaMaquina key={m.id} m={m} />
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Agregar máquina</h2>
        <NuevaMaquinaForm />
      </section>

      <section id="calendario" className="flex scroll-mt-20 flex-col gap-3">
        <h2 className="text-lg">Calendario de la planta</h2>
        <p className="max-w-3xl text-sm">
          Los feriados, los días que no se trabaja y el mantenimiento de cada máquina. El tablero de{" "}
          <Link href="/control" className="font-semibold text-brand hover:underline">
            Control de producción
          </Link>{" "}
          no los cuenta como horas disponibles ni como parada, y reparte la meta entre los demás días.
        </p>
        <ListaCierres cierres={proximos} vacio="No hay feriados ni cierres cargados de hoy en adelante." />
        {pasados.length > 0 && (
          <details className="text-sm">
            <summary className="cursor-pointer py-1 font-semibold text-brand">Anteriores ({pasados.length})</summary>
            <div className="mt-2">
              <ListaCierres cierres={pasados} vacio="" />
            </div>
          </details>
        )}
        <NuevoCierreForm maquinas={maquinas.filter((m) => m.activa).map((m) => ({ id: m.id, nombre: m.nombre }))} />
        <div className="grid max-w-4xl grid-cols-1 gap-4 md:grid-cols-2">
          <MetaForm mes={hoy.slice(0, 7)} kg={new Intl.NumberFormat("es-AR").format(metaVigente(plan.metas, hoy))} />
          <MedicionForm desde={plan.medicionDesde} />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">
          Personal <span className="text-sm font-normal">({activos} trabajando)</span>
        </h2>
        <p className="max-w-3xl text-sm">
          El personal son los usuarios de planta: cada operario entra a la tablet con su usuario, que tiene el sector en el
          que trabaja. La tablet pregunta quién está en cada máquina al arrancar y en el cambio de turno, y propone a
          quien inició sesión. Las altas, el sector y las bajas se manejan en{" "}
          {u.rol === "admin" ? (
            <Link href="/usuarios" className="font-semibold text-brand hover:underline">
              Usuarios
            </Link>
          ) : (
            "Usuarios (lo hace el administrador)"
          )}
          .
        </p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {SECTORES.map((s) => {
            const delSector = personal.filter((o) => o.sector === s);
            return (
              <div key={s} className="rounded-btn border border-line p-4">
                <h3 className="mb-2 text-base font-semibold uppercase tracking-wide text-foreground/70">{ETIQUETA_SECTOR[s]}</h3>
                {delSector.length === 0 ? (
                  <p className="text-sm">Sin operarios.</p>
                ) : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {delSector.map((o) => (
                      <li key={o.id} className={o.activo ? "font-semibold text-strong" : "text-foreground/60"}>
                        {o.nombre}
                        {!o.activo && " (inactivo)"}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">Pantallas de TV</h2>
        <p className="max-w-3xl text-sm">
          Cada sector puede tener una tele que muestra qué hace cada máquina, qué sigue y qué viene de otro sector. Se
          actualiza sola cada 30 segundos y no pide usuario: la tele entra con el enlace de su pantalla, o abriendo{" "}
          <span className="font-mono font-semibold text-strong">/tv</span> y escribiendo el código. Si un código se filtra,
          dale uno nuevo: la tele que tenía el anterior deja de ver la pantalla.
        </p>
        {filasPantallas.length > 0 && (
          <div className="overflow-x-auto rounded-btn border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-tint text-xs uppercase tracking-wide">
                <tr>
                  <th className={TH}>Nombre</th>
                  <th className={TH}>Sector</th>
                  <th className={TH}>Código</th>
                  <th className={TH}>Enlace</th>
                  <th className={TH}>Conexión</th>
                  <th className={TH} />
                </tr>
              </thead>
              <tbody>
                {filasPantallas.map((p) => (
                  <FilaPantalla key={p.id} p={p} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <NuevaPantallaForm />
      </section>
    </div>
  );
}
