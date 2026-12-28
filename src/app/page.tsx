import Link from "next/link";
import { Suspense } from "react";
import { desc, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, presupuestos } from "@/db/schema";
import { getUsuarioActual, inicioDe, tienePermiso } from "@/lib/auth";
import { tieneOficina } from "@/lib/permisos";
import { aceptadosSinFacturar, listosParaFacturar } from "@/lib/comprobantes";
import { contarPendientesIpn } from "@/lib/articulos";
import { dolarEfectivo } from "@/lib/dolar";
import { parametrosVigentes } from "@/lib/parametros";

export default function Home() {
  return (
    <AppShell active="/" title="Inicio">
      <Suspense fallback={<p className="text-sm">Cargando…</p>}>
        <Contenido />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

async function Contenido() {
  const usuario = await getUsuarioActual();
  if (!tieneOficina(usuario.permisos)) redirect(inicioDe(usuario));
  const vePresupuestos = tienePermiso(usuario, "presupuestos.ver");
  // Sin "presupuestos.todos" los numeros son solo de los suyos.
  const propios = tienePermiso(usuario, "presupuestos.todos") ? undefined : eq(presupuestos.vendedorId, usuario.id);
  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);

  const params = await parametrosVigentes();
  const factura = tienePermiso(usuario, "facturacion");
  const veArticulos = tienePermiso(usuario, "articulos.ver");
  const [dolar, conteo, ultimos, sinFacturar, listos, paraIpn] = await Promise.all([
    dolarEfectivo(params.dolarModo, params.dolar),
    db
      .select({
        mes: sql<number>`count(*) filter (where ${presupuestos.creadoEn} >= ${inicioMes})`,
        pendientes: sql<number>`count(*) filter (where ${presupuestos.estado} = 'enviado')`,
        aceptados: sql<number>`count(*) filter (where ${presupuestos.estado} = 'aceptado' and ${presupuestos.creadoEn} >= ${inicioMes})`,
      })
      .from(presupuestos)
      .where(propios),
    vePresupuestos
      ? db
      .select({
        id: presupuestos.id,
        numero: presupuestos.numero,
        creadoEn: presupuestos.creadoEn,
        estado: presupuestos.estado,
        cliente: clientes.razonSocial,
      })
      .from(presupuestos)
      .innerJoin(clientes, eq(presupuestos.clienteId, clientes.id))
      .where(propios)
      .orderBy(desc(presupuestos.id))
      .limit(5)
      : Promise.resolve([]),
    factura ? aceptadosSinFacturar() : Promise.resolve(null),
    // Al terminar la produccion se factura.
    factura ? listosParaFacturar() : Promise.resolve([]),
    veArticulos ? contarPendientesIpn() : Promise.resolve(0),
  ]);
  const c = conteo[0];

  const stats: { label: string; value: string; href?: string }[] = [
    ...(vePresupuestos
      ? [
          { label: "Presupuestos del mes", value: String(Number(c.mes)) },
          { label: "Enviados, sin respuesta", value: String(Number(c.pendientes)), href: "/presupuestos?estado=enviado" },
          { label: "Aceptados del mes", value: String(Number(c.aceptados)) },
        ]
      : []),
    ...(sinFacturar !== null ? [{ label: "Aceptados sin facturar", value: String(sinFacturar), href: "/presupuestos?estado=aceptado" }] : []),
    // Codigos nuevos de OT o notas de venta que todavia no estan en iPN.
    ...(paraIpn > 0 ? [{ label: "Códigos para cargar en iPN", value: String(paraIpn), href: "/articulos#para-ipn" }] : []),
    {
      label: dolar.fuente === "manual" ? "Dólar (manual)" : "Dólar oficial (venta BNA)",
      value: peso.format(dolar.venta),
    },
  ];

  return (
    <>
      <p className="mb-4 text-sm">
        Hola, <span className="font-semibold text-strong">{usuario.nombre}</span>.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => {
          const cuerpo = (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">{s.label}</p>
              <p className="mt-2 text-3xl font-bold text-brand">{s.value}</p>
            </>
          );
          return s.href ? (
            <Link key={s.label} href={s.href} className="rounded-btn border border-line bg-tint p-4 hover:border-brand">
              {cuerpo}
            </Link>
          ) : (
            <div key={s.label} className="rounded-btn border border-line bg-tint p-4">
              {cuerpo}
            </div>
          );
        })}
      </div>

      {listos.length > 0 && (
        <section className="mt-8 rounded-btn border border-line p-6">
          <h2 className="text-lg">Listos para facturar</h2>
          <p className="mt-1 text-sm text-foreground/70">Terminó la producción de todas sus OT y falta registrar la factura.</p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {listos.map((l) => (
              <li key={l.id} className="flex items-center justify-between py-2">
                <Link href={`/presupuestos/${l.id}`} className="font-semibold text-brand hover:underline">
                  {l.numero}
                </Link>
                <span className="mx-4 flex-1 truncate">{l.cliente}</span>
                <span className="text-xs">
                  Falta facturar <span className="font-semibold text-strong">{peso.format(l.saldo)}</span>
                  {l.segunNv ? " (según la nota de venta)" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 rounded-btn border border-line p-6">
        <h2 className="text-lg">Últimos presupuestos</h2>
        {ultimos.length === 0 ? (
          <p className="mt-2 text-sm">
            Todavía no hay presupuestos cargados. Creá el primero con{" "}
            <span className="font-semibold text-brand">+ Nuevo presupuesto</span>.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {ultimos.map((u) => (
              <li key={u.id} className="flex items-center justify-between py-2">
                <Link href={`/presupuestos/${u.id}`} className="font-semibold text-brand hover:underline">
                  {u.numero}
                </Link>
                <span className="mx-4 flex-1 truncate">{u.cliente}</span>
                <span className="text-xs">{fecha.format(u.creadoEn)} · {u.estado}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
