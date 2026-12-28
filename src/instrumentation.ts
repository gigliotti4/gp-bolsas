export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.ASANA_SYNC_ACTIVO === "1") {
    const { programarSincronizacion } = await import("./lib/asana/programar");
    programarSincronizacion();
  }
}
