import "server-only";
import { sincronizarAsana } from "./sincronizar";

/** Cada cuanto se le pregunta a Asana (decidido el 2026-12-28). */
export const INTERVALO_ASANA_MS = 5 * 60_000;

const reloj = globalThis as unknown as { __asanaReloj?: ReturnType<typeof setInterval> };

/**
 * Arranca la sincronizacion periodica dentro del servidor (lo llama
 * `instrumentation.ts`). Solo con `ASANA_SYNC_ACTIVO=1`: en desarrollo y en
 * pruebas no corre salvo que se prenda a proposito.
 */
export function programarSincronizacion() {
  if (process.env.ASANA_SYNC_ACTIVO !== "1" || reloj.__asanaReloj) return;
  const correr = () =>
    sincronizarAsana()
      .then((r) => {
        if (r.errores.length || r.creadas.length || r.actualizadas.length) {
          console.log(`[asana] ${r.creadas.length} nuevas, ${r.actualizadas.length} actualizadas, ${r.avisos.length} avisos, ${r.errores.length} errores`);
        }
        for (const e of r.errores) console.error(`[asana] ${e}`);
      })
      .catch((e) => console.error("[asana]", e));
  // La primera, al minuto de arrancar (que el servidor termine de levantar).
  setTimeout(correr, 60_000);
  reloj.__asanaReloj = setInterval(correr, INTERVALO_ASANA_MS);
}
