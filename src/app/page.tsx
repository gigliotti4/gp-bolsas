import Link from "next/link";
import { Suspense } from "react";
import { desc, eq, sql } from "drizzle-orm";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { AccesosDirectos, EncabezadoUsuario, TarjetasPrincipales } from "@/components/PanelAccesos";
import { db } from "@/db";
import { clientes, presupuestos } from "@/db/schema";
import { getUsuarioActual, inicioDe, tienePermiso } from "@/lib/auth";
import { tieneOficina } from "@/lib/permisos";
import { aceptadosSinFacturar, listosParaFacturar } from "@/lib/comprobantes";
import { contarPendientesIpn } from "@/lib/articulos";
import { dolarEfectivo } from "@/lib/dolar";
import { parametrosVigentes } from "@/lib/parametros";
import { ordenesEnProduccion, type OtEnPlanta } from "@/lib/produccion";
import { fechaCorta, fechaIso } from "@/lib/ot/formato";
import { ETIQUETA_ESTADO_ETAPA, ETIQUETA_SECTOR } from "@/lib/ot/opciones";
import { bobinasDelSector } from "@/lib/ot/bobinas";

export default function Home() {
  return (
    <AppShell active="/" title="Dashboard">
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
  const veOrdenes = tienePermiso(usuario, "ordenes.ver");
  const [dolar, conteo, ultimos, sinFacturar, listos, paraIpn, enPlanta] = await Promise.all([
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
    veOrdenes ? ordenesEnProduccion() : Promise.resolve(null),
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
      {/* Lo mismo que el menu del celular: quien es, las cuatro secciones principales y los demas accesos. */}
      <div className="flex flex-col gap-6">
        <EncabezadoUsuario usuario={usuario} />
        <TarjetasPrincipales usuario={usuario} excluir="/" columnas="grid-cols-2 lg:grid-cols-4" />
        <AccesosDirectos usuario={usuario} excluir="/" columnas="grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4" compacto />
      </div>

      <h2 className="mb-3 mt-8 text-base font-semibold text-strong">Números</h2>
      {/* De a dos tambien en el celular; si quedan impares, el ultimo (el dolar) va a lo ancho. */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 [&>:last-child:nth-child(odd)]:col-span-2 xl:[&>:last-child:nth-child(odd)]:col-span-1">
        {stats.map((s) => {
          const cuerpo = (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-foreground/70">{s.label}</p>
              <p className="mt-1 text-2xl font-bold text-brand sm:mt-2 sm:text-3xl">{s.value}</p>
            </>
          );
          return s.href ? (
            <Link key={s.label} href={s.href} className="rounded-btn border border-line bg-tint p-3 hover:border-brand sm:p-4">
              {cuerpo}
            </Link>
          ) : (
            <div key={s.label} className="rounded-btn border border-line bg-tint p-3 sm:p-4">
              {cuerpo}
            </div>
          );
        })}
      </div>

      {enPlanta !== null && <OtsEnProduccion ots={enPlanta} hoy={fechaIso(new Date())} />}

      {listos.length > 0 && (
        <section className="mt-8 rounded-btn border border-line p-4 sm:p-6">
          <h2 className="text-lg">Listos para facturar</h2>
          <p className="mt-1 text-sm text-foreground/70">Terminó la producción de todas sus OT y falta registrar la factura.</p>
          <ul className="mt-3 divide-y divide-line text-sm">
            {listos.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                <Link href={`/presupuestos/${l.id}`} className="font-semibold text-brand hover:underline">
                  {l.numero}
                </Link>
                <span className="min-w-0 flex-1 truncate">{l.cliente}</span>
                <span className="w-full text-xs sm:w-auto">
                  Falta facturar <span className="font-semibold text-strong">{peso.format(l.saldo)}</span>
                  {l.segunNv ? " (según la nota de venta)" : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-8 rounded-btn border border-line p-4 sm:p-6">
        <h2 className="text-lg">Últimos presupuestos</h2>
        {ultimos.length === 0 ? (
          <p className="mt-2 text-sm">
            Todavía no hay presupuestos cargados. Creá el primero con{" "}
            <span className="font-semibold text-brand">+ Nuevo presupuesto</span>.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-line text-sm">
            {ultimos.map((u) => (
              <li key={u.id} className="flex flex-wrap items-center justify-between gap-x-4 py-2">
                <Link href={`/presupuestos/${u.id}`} className="font-semibold text-brand hover:underline">
                  {u.numero}
                </Link>
                <span className="min-w-0 flex-1 truncate">{u.cliente}</span>
                <span className="w-full text-xs sm:w-auto">{fecha.format(u.creadoEn)} · {u.estado}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

const CLASE_ETAPA: Record<OtEnPlanta["etapas"][number]["estado"], string> = {
  pendiente: "bg-tint text-foreground",
  en_curso: "bg-brand text-white",
  pausada: "aviso-atencion",
  terminada: "bg-tint text-brand",
};

/** Todas las OT que estan en planta: como va cada sector y en que maquina. */
function OtsEnProduccion({ ots, hoy }: { ots: OtEnPlanta[]; hoy: string }) {
  return (
    <section className="mt-8 rounded-btn border border-line p-4 sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg">
          OT en producción <span className="text-base font-normal">({ots.length})</span>
        </h2>
        <Link href="/ordenes?estado=en_produccion" className="text-sm font-semibold text-brand hover:underline">
          Ver en el listado
        </Link>
      </div>
      {ots.length === 0 ? (
        <p className="mt-2 text-sm">No hay órdenes en producción.</p>
      ) : (
        <>
        {/* En el celular se ven las primeras (las urgentes van primero); el boton muestra el resto sin recargar. */}
        <input type="checkbox" id="ver-todas-ot" className="peer sr-only" />
        <ul className="mt-3 divide-y divide-line text-sm max-md:[&>li:nth-child(n+7)]:hidden max-md:peer-checked:[&>li:nth-child(n+7)]:flex">
          {ots.map((o) => {
            const vencida = o.fechaEntrega < hoy;
            return (
              <li key={o.id} className="flex flex-col gap-2 py-3 lg:flex-row lg:items-center lg:gap-4">
                <div className="min-w-0 lg:w-[22rem] lg:shrink-0">
                  <p className="flex flex-wrap items-center gap-2">
                    <Link href={`/ordenes/${o.id}`} className="font-semibold text-brand hover:underline">
                      OT {o.numero}
                    </Link>
                    {o.urgente && <span className="rounded-btn aviso-error px-2 py-0.5 text-xs font-bold uppercase">Urgente</span>}
                    <span className={`text-xs ${vencida ? "font-semibold text-danger" : ""}`}>
                      {vencida ? "Vencida" : "Entrega"} {fechaCorta(o.fechaEntrega)}
                    </span>
                  </p>
                  <p className="truncate font-semibold text-strong">{o.cliente}</p>
                  <p className="truncate text-xs">{o.trabajo}</p>
                </div>
                <div className="flex flex-1 flex-wrap gap-2">
                  {o.etapas.map((e) => (
                    <span
                      key={e.id}
                      className={`rounded-btn px-2 py-1 text-xs ${CLASE_ETAPA[e.estado]} ${e.problema ? "outline outline-2 outline-[color:var(--danger)]" : ""}`}
                      title={e.problema ? "El sector avisó un problema" : undefined}
                    >
                      <span className="font-semibold">{ETIQUETA_SECTOR[e.sector]}</span> · {ETIQUETA_ESTADO_ETAPA[e.estado].toLowerCase()}
                      {e.maquina && ` · ${e.maquina}`}
                      {o.bobinas && e.estado !== "terminada" && (o.bobinas.previstas > 0 || bobinasDelSector(o.bobinas.resumen, e.sector) > 0) &&
                        ` · ${bobinasDelSector(o.bobinas.resumen, e.sector)}${o.bobinas.previstas ? `/${o.bobinas.previstas}` : ""} bob.`}
                      {e.problema && " · problema"}
                    </span>
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
        {ots.length > OT_EN_CELULAR && (
          // El hidden va en un contenedor: `.btn` esta fuera de las capas de Tailwind y le gana.
          <div className="mt-2 md:hidden peer-checked:hidden">
            <label htmlFor="ver-todas-ot" className="btn btn-secondary w-full cursor-pointer">
              Ver las {ots.length - OT_EN_CELULAR} restantes
            </label>
          </div>
        )}
        </>
      )}
    </section>
  );
}

/** Cuantas OT en produccion se ven de entrada en el celular (va de la mano con `nth-child(n+7)`). */
const OT_EN_CELULAR = 6;
