/** "1" si este navegador recibe push: los avisos de la pagina no repiten la notificacion del sistema operativo. */
export const CLAVE_PUSH_ACTIVO = "gp_push_activo";

export function pushActivo(): boolean {
  return localStorage.getItem(CLAVE_PUSH_ACTIVO) === "1";
}
