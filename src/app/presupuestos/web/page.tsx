import Link from "next/link";
import { Suspense } from "react";
import { Download, UserCheck, UserPlus } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { CharlaAsistente } from "@/components/CharlaAsistente";
import { NOMBRE_ASISTENTE } from "@/lib/asistente-web";
import { mensajesDeConversaciones } from "@/lib/asistente-web-datos";
import { requerirPermiso, tienePermiso } from "@/lib/auth";
import { ETIQUETA_ARCHIVO_PEDIDO, pesoLegible } from "@/lib/archivos-pedido";
import { coincidenciaPorCuit, type CoincidenciaCuit } from "@/lib/cliente-de-pedido";
import { archivosDePedidos, clientesPorCuit, listarPedidosWeb } from "@/lib/pedidos-web";
import { clienteAlAlcance } from "@/lib/permisos";
import { ESTADOS_PEDIDO_WEB, ETIQUETA_ESTADO_PEDIDO_WEB, type EstadoPedidoWeb } from "@/lib/pedidos-web-estados";
import { descartarPedidoWeb, reabrirPedidoWeb } from "./actions";

export default function PedidosWebPage({ searchParams }: PageProps<"/presupuestos/web">) {
  return (
    <AppShell active="/presupuestos" title="Pedidos del cotizador web">
      <Suspense fallback={<p className="text-sm">Cargando pedidos…</p>}>
        <Lista searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

const peso = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

/** Link de WhatsApp al telefono que dejo el visitante (se asume Argentina si no trae codigo de pais). */
function linkWhatsapp(telefono: string, nombre: string): string {
  let d = telefono.replace(/\D/g, "").replace(/^00/, "");
  if (!d.startsWith("54")) d = `54${d.replace(/^0/, "")}`;
  const texto = `Hola ${nombre.split(" ")[0]}, te escribimos de GP Bolsas por la cotización que pediste en la web.`;
  return `https://wa.me/${d}?text=${encodeURIComponent(texto)}`;
}

async function Lista({ searchParams }: { searchParams: PageProps<"/presupuestos/web">["searchParams"] }) {
  const usuario = await requerirPermiso("presupuestos.ver");
  const puedeEditar = tienePermiso(usuario, "presupuestos.editar");
  const sp = await searchParams;
  const estado: EstadoPedidoWeb | "todos" =
    typeof sp.estado === "string" && (["todos", ...ESTADOS_PEDIDO_WEB] as string[]).includes(sp.estado)
      ? (sp.estado as EstadoPedidoWeb | "todos")
      : "nuevo";
  const pedidos = await listarPedidosWeb(estado);
  const charlas = await mensajesDeConversaciones(pedidos.flatMap((p) => (p.conversacionId ? [p.conversacionId] : [])));
  const archivos = await archivosDePedidos(pedidos.map((p) => p.id));
  const porCuit = await clientesPorCuit(pedidos.map((p) => p.cuit));
  const alAlcance = (vendedorId: number | null) => clienteAlAlcance(usuario, vendedorId);
  const verClientes = tienePermiso(usuario, "clientes.ver");

  const filtros: { valor: EstadoPedidoWeb | "todos"; etiqueta: string }[] = [
    ...ESTADOS_PEDIDO_WEB.map((e) => ({ valor: e, etiqueta: ETIQUETA_ESTADO_PEDIDO_WEB[e] })),
    { valor: "todos", etiqueta: "Todos" },
  ];

  return (
    <>
      <p className="mb-4 text-sm">
        Lo que cotizaron los clientes en gpbolsas.com.ar, en el cotizador o charlando con {NOMBRE_ASISTENTE}, el asistente del sitio. El precio es el que
        vieron en la web (contado, con factura, sin IVA, con el dólar y los parámetros de ese momento).{" "}
        <strong>Crear presupuesto</strong> abre el editor con la bolsa cargada para elegir o dar de alta el cliente.
      </p>
      <nav className="mb-4 flex flex-wrap gap-2 text-sm" aria-label="Filtrar por estado">
        {filtros.map((f) => (
          <Link
            key={f.valor}
            href={f.valor === "nuevo" ? "/presupuestos/web" : `/presupuestos/web?estado=${f.valor}`}
            className={`rounded-btn border px-3 py-1 ${estado === f.valor ? "border-brand bg-tint font-semibold text-brand" : "border-line"}`}
          >
            {f.etiqueta}
          </Link>
        ))}
        <Link href="/presupuestos/web/charlas" className="ml-auto self-center text-sm hover:underline">
          Charlas con {NOMBRE_ASISTENTE}
        </Link>
        <Link href="/presupuestos" className="self-center text-sm hover:underline">
          ← Presupuestos
        </Link>
      </nav>

      {pedidos.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">
          {estado === "nuevo" ? "No hay pedidos web sin atender." : "No hay pedidos web con ese estado."}
        </p>
      ) : (
        <ul className="grid gap-3">
          {pedidos.map((p) => (
            <li key={p.id} id={`pedido-${p.id}`} className="scroll-mt-4 rounded-btn border border-line p-4 text-sm target:border-brand target:ring-2 target:ring-brand/30">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-strong">
                  #{p.id} · {p.empresa ? `${p.empresa} (${p.nombre})` : p.nombre}
                </p>
                <p className="text-xs">
                  {fecha.format(p.creadoEn)} · {p.origen === "asistente" ? `Chat con ${NOMBRE_ASISTENTE}` : "Cotizador"} ·{" "}
                  {ETIQUETA_ESTADO_PEDIDO_WEB[p.estado]}
                  {p.presupuestoId && p.presupuestoNumero && (
                    <>
                      {" "}
                      ·{" "}
                      <Link href={`/presupuestos/${p.presupuestoId}`} className="font-semibold text-brand hover:underline">
                        {p.presupuestoNumero}
                      </Link>
                    </>
                  )}
                  {p.atendidoPorNombre && ` · ${p.atendidoPorNombre}`}
                </p>
              </div>
              <p className="mt-1">{p.resumen}</p>
              <p className="mt-1">
                Precio visto: <strong>{peso.format(p.precio)}</strong> por {p.unidadVenta === "Kg" ? "kg" : "unidad"} · subtotal{" "}
                {peso.format(p.subtotal)}
                {p.polimero > 0 && ` + polímero ${peso.format(p.polimero)}`} (dólar {peso.format(p.dolar)})
              </p>
              <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                <a href={linkWhatsapp(p.telefono, p.nombre)} target="_blank" rel="noopener" className="font-semibold text-brand hover:underline">
                  WhatsApp {p.telefono}
                </a>
                {p.email && (
                  <a href={`mailto:${p.email}`} className="hover:underline">
                    {p.email}
                  </a>
                )}
                {p.cuit && <span>CUIT {p.cuit}</span>}
              </p>
              <ClienteDelPedido coincidencia={coincidenciaPorCuit(p.cuit, porCuit, alAlcance)} conFicha={verClientes} />
              {p.comentario && <p className="mt-2 rounded-btn bg-tint px-3 py-2 whitespace-pre-line">{p.comentario}</p>}
              {(archivos.get(p.id)?.length ?? 0) > 0 && (
                <div className="mt-3 flex flex-wrap gap-3">
                  {archivos.get(p.id)!.map((a) => (
                    <figure key={a.id} className="w-48 rounded-btn border border-line p-2">
                      <a href={`/presupuestos/web/archivo/${a.id}`} target="_blank" rel="noopener" title="Ver en grande">
                        {/* eslint-disable-next-line @next/next/no-img-element -- archivo servido por nuestra ruta, tamaño variable */}
                        <img
                          src={`/presupuestos/web/archivo/${a.id}`}
                          alt={ETIQUETA_ARCHIVO_PEDIDO[a.tipo]}
                          loading="lazy"
                          className="h-36 w-full rounded-btn bg-white object-contain"
                        />
                      </a>
                      <figcaption className="mt-2 grid gap-1 text-xs">
                        <span className="font-semibold text-strong">{ETIQUETA_ARCHIVO_PEDIDO[a.tipo]}</span>
                        {a.detalle && <span>{a.detalle}</span>}
                        <a
                          href={`/presupuestos/web/archivo/${a.id}?descargar=1`}
                          className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
                          title={a.nombre}
                        >
                          <Download size={14} aria-hidden="true" /> Descargar ({pesoLegible(a.tamano)})
                        </a>
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
              {p.conversacionId && (
                <details className="mt-2">
                  <summary className="cursor-pointer font-semibold text-brand">Ver la charla con {NOMBRE_ASISTENTE}</summary>
                  <div className="mt-2">
                    <CharlaAsistente mensajes={charlas.get(p.conversacionId) ?? []} />
                  </div>
                </details>
              )}
              {puedeEditar && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {p.estado === "nuevo" && (
                    <>
                      <Link href={`/presupuestos/nuevo?pedidoWeb=${p.id}`} className="btn btn-primary">
                        Crear presupuesto
                      </Link>
                      <form action={descartarPedidoWeb}>
                        <input type="hidden" name="id" value={p.id} />
                        <button type="submit" className="btn btn-secondary">
                          Descartar
                        </button>
                      </form>
                    </>
                  )}
                  {p.estado === "descartado" && (
                    <form action={reabrirPedidoWeb}>
                      <input type="hidden" name="id" value={p.id} />
                      <button type="submit" className="btn btn-secondary">
                        Volver a la bandeja
                      </button>
                    </form>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** Si el que mando el pedido ya es cliente, reconocido por el CUIT. Sin CUIT no dice nada. */
function ClienteDelPedido({ coincidencia: c, conFicha }: { coincidencia: CoincidenciaCuit; conFicha: boolean }) {
  if (c.tipo === "sin-cuit") return null;
  if (c.tipo === "nuevo") {
    return (
      <p className="mt-2 flex items-center gap-1.5 text-xs">
        <UserPlus size={14} aria-hidden="true" /> Cliente nuevo: ese CUIT no está en ningún cliente.
      </p>
    );
  }
  if (c.tipo === "ajeno") {
    return (
      <p className="mt-2 flex items-center gap-1.5 rounded-btn aviso-atencion px-3 py-2 text-xs">
        <UserCheck size={14} aria-hidden="true" /> Ya es cliente de {c.vendedores.join(" y ")}: avisale antes de cotizar.
      </p>
    );
  }
  return (
    <p className="mt-2 flex flex-wrap items-center gap-1.5 rounded-btn bg-tint px-3 py-2 text-xs">
      <UserCheck size={14} aria-hidden="true" className="text-brand" />
      <span className="font-semibold text-strong">Ya es cliente:</span>
      {c.clientes.map((cl, i) => (
        <span key={cl.id}>
          {i > 0 && "· "}
          {conFicha ? (
            <Link href={`/clientes/${cl.id}`} className="font-semibold text-brand hover:underline">
              {cl.nombre}
            </Link>
          ) : (
            cl.nombre
          )}
          {cl.vendedor && ` (de ${cl.vendedor})`}
        </span>
      ))}
    </p>
  );
}
