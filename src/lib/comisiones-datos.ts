import "server-only";
import { and, eq, lt, ne } from "drizzle-orm";
import { db } from "@/db";
import { comisionesCanal, presupuestos } from "@/db/schema";
import { calcularComision, completarReglas, esPrimeraCompra, type ComisionCalculada, type ReglasComision } from "./comisiones";
import type { PresupuestoCompleto } from "./presupuestos";
import { facturadoPorPresupuesto } from "./comprobantes";

/** Reglas de comision por canal; los canales sin fila guardada valen 0. */
export async function reglasComisionVigentes(): Promise<ReglasComision> {
  return completarReglas(await db.select().from(comisionesCanal));
}

/**
 * Comision que corresponde a un presupuesto aceptado: regla del canal del cliente,
 * "primera compra" si el cliente no tenia otro aceptado antes ni ventas en el sistema
 * anterior. Se calcula sobre lo facturado (neto sin IVA, las notas de credito
 * restan): sin facturas, la comision es 0. Null si no esta aceptado o el cliente
 * no tiene canal.
 */
export async function comisionDelPresupuesto(pres: PresupuestoCompleto): Promise<ComisionCalculada | null> {
  if (pres.p.estado !== "aceptado" || !pres.cliente.canal) return null;
  const [reglas, facturado, anteriores] = await Promise.all([
    reglasComisionVigentes(),
    facturadoPorPresupuesto([pres.p.id]),
    db
      .select({ id: presupuestos.id })
      .from(presupuestos)
      .where(
        and(
          eq(presupuestos.clienteId, pres.cliente.id),
          eq(presupuestos.estado, "aceptado"),
          ne(presupuestos.id, pres.p.id),
          lt(presupuestos.estadoEn, pres.p.estadoEn),
        ),
      ),
  ]);
  return calcularComision({
    canal: pres.cliente.canal,
    primeraCompra: esPrimeraCompra({ aceptadosAnteriores: anteriores.length, fechaUltimaVenta: pres.cliente.fechaUltimaVenta }),
    reglas,
    base: facturado.get(pres.p.id) ?? 0,
  });
}
