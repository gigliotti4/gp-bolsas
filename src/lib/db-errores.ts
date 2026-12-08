/** Postgres 23505: violacion de indice unico (dos usuarios pidiendo el mismo numero a la vez). */
export function esViolacionUnica(e: unknown): boolean {
  const c = e as { code?: string; cause?: { code?: string } };
  return c?.code === "23505" || c?.cause?.code === "23505";
}
