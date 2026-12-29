import { getUsuarioOpcional } from "@/lib/auth";
import { endpointValido } from "@/lib/push";
import { estadoDispositivo } from "@/lib/push-datos";

/**
 * Si este dispositivo recibe notificaciones y la clave publica para activarlas. Es POST
 * porque la direccion del dispositivo es un dato privado: en la URL quedaria en los logs.
 */
export async function POST(req: Request) {
  const usuario = await getUsuarioOpcional();
  if (!usuario) return new Response("No autorizado", { status: 401 });
  const cuerpo = (await req.json().catch(() => null)) as { endpoint?: unknown } | null;
  const endpoint = endpointValido(cuerpo?.endpoint) ? cuerpo.endpoint : null;
  return Response.json(await estadoDispositivo(usuario.id, endpoint), { headers: { "Cache-Control": "private, no-store" } });
}
