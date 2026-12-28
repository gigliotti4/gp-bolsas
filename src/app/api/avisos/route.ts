import type { NextRequest } from "next/server";
import { leerDesde } from "@/lib/avisos";
import { avisosDesde } from "@/lib/avisos-datos";
import { clienteAlAlcance } from "@/lib/permisos";
import { usuarioConPermiso } from "@/lib/pdf/respuesta";

/** Pedidos web nuevos para la campanita de la cabecera (`AvisosPedidos`): quien ve la bandeja. */
export async function GET(req: NextRequest) {
  const usuario = await usuarioConPermiso("presupuestos.ver");
  if (usuario instanceof Response) return usuario;
  const respuesta = await avisosDesde(leerDesde(req.nextUrl.searchParams.get("desde")), (v) => clienteAlAlcance(usuario, v));
  return Response.json(respuesta, { headers: { "Cache-Control": "private, no-store" } });
}
