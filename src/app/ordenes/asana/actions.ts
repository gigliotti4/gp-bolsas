"use server";

import { revalidatePath } from "next/cache";
import { requerirPermiso } from "@/lib/auth";
import { sincronizarAsana } from "@/lib/asana/sincronizar";

export type SincronizarState = { ok?: string; error?: string } | undefined;

/** "Sincronizar ahora": la misma corrida que la de cada 5 minutos. */
export async function sincronizarAhora(): Promise<SincronizarState> {
  await requerirPermiso("ordenes.editar");
  const r = await sincronizarAsana();
  revalidatePath("/ordenes/asana");
  revalidatePath("/tablero");
  revalidatePath("/ordenes");
  if (r.omitida) return { error: r.omitida };
  const partes = [
    `${r.revisadas} ${r.revisadas === 1 ? "tarea revisada" : "tareas revisadas"}`,
    r.creadas.length ? `nuevas: ${r.creadas.join(", ")}` : "",
    r.actualizadas.length ? `actualizadas: ${r.actualizadas.join(", ")}` : "",
    r.avisos.length ? `${r.avisos.length} ${r.avisos.length === 1 ? "aviso" : "avisos"}` : "",
  ].filter(Boolean);
  if (r.errores.length) return { error: `${partes.join(" · ")}. Errores: ${r.errores.join(" · ")}`.slice(0, 600) };
  return { ok: partes.join(" · ") };
}
