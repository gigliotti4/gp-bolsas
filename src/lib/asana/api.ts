import "server-only";
import { PROYECTOS_ASANA, type TareaAsana } from "./tarea";

/**
 * Lectura de Asana (solo GET) con el token de `ASANA_TOKEN`. La usa la
 * sincronizacion; nunca escribe en Asana.
 */
const API = "https://app.asana.com/api/1.0";
const CAMPOS_TAREA = "name,notes,completed,created_at,modified_at,due_on,memberships.project.name,memberships.section.name";

export class ErrorAsana extends Error {
  constructor(
    mensaje: string,
    /** Codigo HTTP, si Asana contesto con error (404: la tarea se borro). */
    readonly estado?: number,
  ) {
    super(mensaje);
  }
}

function token(): string {
  const t = process.env.ASANA_TOKEN;
  if (!t) throw new ErrorAsana("Falta ASANA_TOKEN en las variables del servidor.");
  return t;
}

async function pedir(url: string, intento = 0): Promise<Response> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token()}`, Accept: "application/json" }, signal: AbortSignal.timeout(30_000) });
  if ((r.status === 429 || r.status >= 500) && intento < 3) {
    const espera = Number(r.headers.get("retry-after")) || 2 ** intento * 2;
    await new Promise((ok) => setTimeout(ok, Math.min(espera, 60) * 1000));
    return pedir(url, intento + 1);
  }
  if (r.status === 401) throw new ErrorAsana("Asana rechazó el token (vencido o revocado).");
  if (!r.ok) throw new ErrorAsana(`Asana respondió ${r.status} en ${new URL(url).pathname}.`, r.status);
  return r;
}

type Pagina<T> = { data: T; next_page?: { offset: string } | null };

/** GET con todas las paginas. */
async function todo<T>(ruta: string): Promise<T[]> {
  const salida: T[] = [];
  let offset: string | null = null;
  do {
    const url = new URL(API + ruta);
    url.searchParams.set("limit", "100");
    if (offset) url.searchParams.set("offset", offset);
    const pagina = (await (await pedir(url.toString())).json()) as Pagina<T[]>;
    salida.push(...pagina.data);
    offset = pagina.next_page?.offset ?? null;
  } while (offset);
  return salida;
}

async function uno<T>(ruta: string): Promise<T> {
  return ((await (await pedir(API + ruta)).json()) as Pagina<T>).data;
}

type TareaApi = {
  gid: string;
  name: string;
  notes: string | null;
  completed: boolean;
  created_at: string;
  modified_at: string;
  due_on: string | null;
  memberships?: { project?: { name?: string } | null; section?: { name?: string } | null }[];
};

const tareaDe = (t: TareaApi): TareaAsana => ({
  gid: t.gid,
  nombre: t.name ?? "",
  notas: t.notes ?? "",
  completada: Boolean(t.completed),
  creada: t.created_at,
  modificada: t.modified_at,
  vence: t.due_on,
  ubicaciones: (t.memberships ?? []).map((m) => ({ proyecto: m.project?.name?.trim() ?? "", seccion: m.section?.name?.trim() ?? "" })),
});

const proyectosCache = globalThis as unknown as { __asanaProyectos?: { gid: string; nombre: string }[] };

/** Los proyectos de produccion del equipo "GP Bolsas" (Extrusion, Impresion, Confeccion, Administracion). */
export async function proyectosProduccion(): Promise<{ gid: string; nombre: string }[]> {
  if (proyectosCache.__asanaProyectos) return proyectosCache.__asanaProyectos;
  const ws = (await todo<{ gid: string; name: string }>("/workspaces")).find((w) => /gerdplast/i.test(w.name));
  if (!ws) throw new ErrorAsana("No encontré el espacio de trabajo de la fábrica en Asana.");
  const equipo = (await todo<{ gid: string; name: string }>(`/organizations/${ws.gid}/teams`)).find((t) => /gp bolsas/i.test(t.name));
  if (!equipo) throw new ErrorAsana("No encontré el equipo GP Bolsas en Asana.");
  const proyectos = (await todo<{ gid: string; name: string }>(`/teams/${equipo.gid}/projects`))
    .map((p) => ({ gid: p.gid, nombre: p.name.trim() }))
    .filter((p) => (PROYECTOS_ASANA as readonly string[]).includes(p.nombre));
  if (proyectos.length === 0) throw new ErrorAsana("No encontré los proyectos de producción en Asana.");
  proyectosCache.__asanaProyectos = proyectos;
  return proyectos;
}

/** Tareas de un proyecto modificadas desde `desde` (completadas incluidas). */
export async function tareasModificadas(proyectoGid: string, desde: Date): Promise<TareaAsana[]> {
  const q = new URLSearchParams({ modified_since: desde.toISOString(), opt_fields: CAMPOS_TAREA });
  return (await todo<TareaApi>(`/projects/${proyectoGid}/tasks?${q}`)).map(tareaDe);
}

export async function tarea(gid: string): Promise<TareaAsana> {
  return tareaDe(await uno<TareaApi>(`/tasks/${gid}?opt_fields=${CAMPOS_TAREA}`));
}

export type AdjuntoAsana = { gid: string; nombre: string; url: string | null };

export async function adjuntos(tareaGid: string): Promise<AdjuntoAsana[]> {
  const lista = await todo<{ gid: string; name: string; download_url?: string | null }>(`/tasks/${tareaGid}/attachments?opt_fields=name,download_url`);
  return lista.map((a) => ({ gid: a.gid, nombre: a.name ?? "", url: a.download_url ?? null }));
}

/** Baja un adjunto (la URL de Asana es firmada y vence a los pocos minutos). */
export async function bajarAdjunto(url: string, maxBytes: number): Promise<Uint8Array | null> {
  const r = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new ErrorAsana(`No se pudo bajar un adjunto de Asana (${r.status}).`);
  const largo = Number(r.headers.get("content-length"));
  if (largo && largo > maxBytes) return null;
  const bytes = new Uint8Array(await r.arrayBuffer());
  return bytes.length > maxBytes ? null : bytes;
}
