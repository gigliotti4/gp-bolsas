import Link from "next/link";
import { Suspense } from "react";
import { desc, eq, sql } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { clientes, presupuestos } from "@/db/schema";
import { getUsuarioActual } from "@/lib/auth";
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
  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);

  const params = await parametrosVigentes();
  const [dolar, conteo, ultimos] = await Promise.all([
    dolarEfectivo(params.dolarModo, params.dolar),
    db
      .select({
        mes: sql<number>`count(*) filter (where ${presupuestos.creadoEn} >= ${inicioMes})`,
        pendientes: sql<number>`count(*) filter (where ${presupuestos.estado} = 'enviado')`,
        aceptados: sql<number>`count(*) filter (where ${presupuestos.estado} = 'aceptado' and ${presupuestos.creadoEn} >= ${inicioMes})`,
      })
      .from(presupuestos),
    db
      .select({
        id: presupuestos.id,
        numero: presupuestos.numero,
        creadoEn: presupuestos.creadoEn,
        estado: presupuestos.estado,
        cliente: clientes.razonSocial,
      })
      .from(presupuestos)
      .innerJoin(clientes, eq(presupuestos.clienteId, clientes.id))
      .orderBy(desc(presupuestos.id))
      .limit(5),
  ]);
  const c = conteo[0];

  const stats = [
    { label: "Presupuestos del mes", value: String(Number(c.mes)) },
    { label: "Enviados, sin respuesta", value: String(Number(c.pendientes)) },
    { label: "Aceptados del mes", value: String(Number(c.aceptados)) },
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
        {stats.map((s) => (
          <div key={s.label} className="rounded-btn border border-line bg-tint p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">{s.label}</p>
            <p className="mt-2 text-3xl font-bold text-brand">{s.value}</p>
          </div>
        ))}
      </div>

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
