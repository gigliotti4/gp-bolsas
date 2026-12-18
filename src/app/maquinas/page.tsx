import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { requerirPermiso } from "@/lib/auth";
import { listarMaquinas, listarOperarios } from "@/lib/maquinas-datos";
import { ETIQUETA_SECTOR, SECTORES } from "@/lib/ot/opciones";
import { FilaMaquina, FilaOperario, NuevaMaquinaForm, NuevoOperarioForm } from "./MaquinaForms";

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

async function Contenido() {
  await requerirPermiso("produccion.control");
  const [maquinas, personal] = await Promise.all([listarMaquinas(), listarOperarios()]);
  const activos = personal.filter((o) => o.activo).length;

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

      <section className="flex flex-col gap-3">
        <h2 className="text-lg">
          Personal <span className="text-sm font-normal">({activos} trabajando)</span>
        </h2>
        <p className="max-w-3xl text-sm">
          Las personas que trabajan en las máquinas. Más adelante la tablet va a preguntar quién está en cada máquina, y
          las ausencias se cargan por persona. Quien deja la planta se marca como inactivo.
        </p>
        {personal.length === 0 ? (
          <p className="rounded-btn border border-line p-6 text-sm">Todavía no hay personal cargado.</p>
        ) : (
          <div className="overflow-x-auto rounded-btn border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-tint text-xs uppercase tracking-wide">
                <tr>
                  <th className={TH}>Nombre</th>
                  <th className={TH}>Sector</th>
                  <th className={`${TH} text-center`}>Trabaja</th>
                  <th className={TH} />
                </tr>
              </thead>
              <tbody>
                {personal.map((o) => (
                  <FilaOperario key={o.id} o={o} />
                ))}
              </tbody>
            </table>
          </div>
        )}
        <h3 className="mt-2 text-base">Agregar persona</h3>
        <NuevoOperarioForm />
      </section>
    </div>
  );
}
