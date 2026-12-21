import { connection } from "next/server";
import { normalizarCodigo } from "@/lib/pantalla";
import { existePantalla } from "@/lib/pantallas-datos";

/**
 * Pedido chico que hace la tele antes de refrescar: confirma que hay conexion
 * con el sistema y dice si la pantalla sigue habilitada (404 si no). Sin login.
 */
export async function GET(_req: Request, ctx: RouteContext<"/tv/[codigo]/estado">) {
  await connection();
  const { codigo: crudo } = await ctx.params;
  const codigo = normalizarCodigo(crudo);
  const existe = codigo !== null && (await existePantalla(codigo));
  return Response.json({ ok: existe }, { status: existe ? 200 : 404, headers: { "Cache-Control": "no-store" } });
}
