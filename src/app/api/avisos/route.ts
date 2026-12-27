import type { NextRequest } from "next/server";
import { leerDesde } from "@/lib/avisos";
import { avisosDesde } from "@/lib/avisos-datos";
import { rechazarSiNoPermiso } from "@/lib/pdf/respuesta";

/** Pedidos web nuevos para la campanita de la cabecera (`AvisosPedidos`): quien ve la bandeja. */
export async function GET(req: NextRequest) {
  const rechazo = await rechazarSiNoPermiso("presupuestos.ver");
  if (rechazo) return rechazo;
  const respuesta = await avisosDesde(leerDesde(req.nextUrl.searchParams.get("desde")));
  return Response.json(respuesta, { headers: { "Cache-Control": "private, no-store" } });
}
