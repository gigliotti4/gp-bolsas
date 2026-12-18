/**
 * Limite de pedidos por origen (ventana fija en memoria) para el endpoint publico
 * del cotizador web. Es una barrera de mejor esfuerzo: en Vercel cada instancia
 * lleva su propia cuenta. Alcanza para frenar a alguien que aprieta el boton en
 * bucle; contra un ataque en serio hace falta el firewall de Vercel.
 */
export class LimitePorClave {
  private readonly cuentas = new Map<string, { desde: number; n: number }>();

  constructor(
    private readonly maximo: number,
    private readonly ventanaMs: number,
  ) {}

  /** true si la clave todavia puede; cuenta el intento. */
  permitir(clave: string, ahora = Date.now()): boolean {
    const c = this.cuentas.get(clave);
    if (!c || ahora - c.desde >= this.ventanaMs) {
      this.cuentas.set(clave, { desde: ahora, n: 1 });
      this.limpiar(ahora);
      return true;
    }
    if (c.n >= this.maximo) return false;
    c.n++;
    return true;
  }

  /** Borra las ventanas vencidas para que el mapa no crezca sin fin. */
  private limpiar(ahora: number) {
    if (this.cuentas.size < 1000) return;
    for (const [k, c] of this.cuentas) if (ahora - c.desde >= this.ventanaMs) this.cuentas.delete(k);
  }
}

/**
 * Origenes que pueden llamar al cotizador (CORS), de COTIZADOR_WEB_ORIGENES
 * separados por coma: "https://www.gpbolsas.com.ar,http://localhost:8006".
 */
export function origenesPermitidos(valor: string | undefined): Set<string> {
  return new Set(
    (valor ?? "")
      .split(",")
      .map((o) => o.trim().replace(/\/+$/, ""))
      .filter(Boolean),
  );
}
