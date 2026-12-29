import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ETIQUETA_ROL, getUsuarioActual, tienePermiso } from "@/lib/auth";
import type { Permiso } from "@/lib/permisos";
import { logout } from "@/app/login/actions";
import {
  ArrowRight,
  Building2,
  Calculator,
  ChartColumn,
  ClipboardList,
  Cog,
  Factory,
  Gauge,
  History,
  House,
  MessagesSquare,
  Package,
  Plus,
  ReceiptText,
  SlidersHorizontal,
  SquareKanban,
  Tablet,
  UserCheck,
  UserCog,
  Users,
} from "lucide-react";
import { MenuMovil } from "./MenuMovil";
import { Notificaciones } from "./Notificaciones";
import { SelectorTema } from "./SelectorTema";
import { AvisosPedidos } from "./AvisosPedidos";
import { AvisosChat } from "./chat/AvisosChat";

type Icono = typeof House;

/** Cada entrada pide un permiso (`src/lib/permisos.ts`); Usuarios es solo del admin. */
const NAV: { href: string; label: string; permiso?: Permiso; soloAdmin?: boolean; icono: Icono; detalle: string }[] = [
  { href: "/", label: "Inicio", icono: House, detalle: "Lo que hay para hacer hoy." },
  { href: "/chat", label: "Chat", icono: MessagesSquare, detalle: "Mensajes entre los usuarios del sistema." },
  { href: "/presupuestos", label: "Presupuestos", permiso: "presupuestos.ver", icono: Calculator, detalle: "Cotizar, enviar y seguir presupuestos." },
  { href: "/notas-venta", label: "Notas de venta", permiso: "presupuestos.ver", icono: ReceiptText, detalle: "Notas de venta emitidas desde los presupuestos." },
  { href: "/ordenes", label: "Órdenes de trabajo", permiso: "ordenes.ver", icono: ClipboardList, detalle: "Alta, edición y PDF de las OT." },
  { href: "/tablero", label: "Tablero de OT", permiso: "ordenes.ver", icono: SquareKanban, detalle: "Las OT por sector y columna, como en Asana." },
  { href: "/clientes", label: "Clientes", permiso: "clientes.ver", icono: Users, detalle: "Fichas, datos fiscales y vendedor de cada cliente." },
  { href: "/articulos", label: "Artículos (iPN)", permiso: "articulos.ver", icono: Package, detalle: "Catálogo y códigos para cargar en iPN." },
  { href: "/ventas", label: "Ventas (iPN)", permiso: "ventas", icono: ChartColumn, detalle: "Historial de ventas importado de iPN." },
  { href: "/vendedores", label: "Vendedores", permiso: "vendedores", icono: UserCheck, detalle: "Vendedores y comisiones por canal." },
  { href: "/parametros", label: "Parámetros y costos", permiso: "parametros", icono: SlidersHorizontal, detalle: "Tarifas, márgenes y dólar del cotizador." },
  { href: "/actividad", label: "Actividad", permiso: "actividad", icono: History, detalle: "Quién hizo qué y cuándo." },
  { href: "/usuarios", label: "Usuarios", soloAdmin: true, icono: UserCog, detalle: "Altas, bajas y permisos de acceso." },
  { href: "/control", label: "Control de producción", permiso: "produccion.control", icono: Gauge, detalle: "Kilos, horas y paradas por máquina." },
  { href: "/maquinas", label: "Máquinas y personal", permiso: "produccion.control", icono: Cog, detalle: "Máquinas, operarios y teles de la planta." },
  { href: "/produccion", label: "Producción (tablet)", permiso: "produccion.tablet", icono: Tablet, detalle: "La tablet de cada sector." },
];

/**
 * Las cuatro tarjetas grandes del menu del celular, en este orden. Produccion
 * abre el Tablero de OT (oficina) o, si no lo ve, la tablet.
 */
const TARJETAS: { label: string; icono: Icono; hrefs: string[] }[] = [
  { label: "Clientes", icono: Users, hrefs: ["/clientes"] },
  { label: "Notas de venta", icono: ReceiptText, hrefs: ["/notas-venta"] },
  { label: "Producción", icono: Factory, hrefs: ["/tablero", "/produccion"] },
  { label: "Chat interno", icono: MessagesSquare, hrefs: ["/chat"] },
];

function itemsDe(usuario: Awaited<ReturnType<typeof getUsuarioActual>>) {
  return NAV.filter((i) => (i.soloAdmin ? usuario.rol === "admin" : !i.permiso || tienePermiso(usuario, i.permiso)));
}

/** "Ugarteche, Mauro" -> "Mauro Ugarteche". */
function nombreVisible(nombre: string): string {
  const coma = nombre.indexOf(",");
  return coma < 0 ? nombre : `${nombre.slice(coma + 1).trim()} ${nombre.slice(0, coma).trim()}`.trim();
}

function iniciales(nombre: string): string {
  return nombreVisible(nombre)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

function claseItem(activo: boolean) {
  return (
    "rounded-btn px-3 py-2 text-sm font-semibold transition-colors " +
    (activo ? "bg-brand text-white" : "text-foreground hover:bg-surface hover:text-brand")
  );
}

/** Menu lateral: el rol sale de la sesion, asi que se transmite en streaming. */
async function SidebarNav({ active }: { active: string }) {
  const usuario = await getUsuarioActual();
  const items = itemsDe(usuario);
  return (
    <>
      <nav className="flex flex-1 flex-col gap-1 p-3">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.href === active ? "page" : undefined}
            className={claseItem(item.href === active)}
          >
            {item.label}
          </Link>
        ))}
      </nav>
      <div className="border-t border-line p-3 text-sm">
        <p className="truncate font-semibold text-strong">{usuario.nombre}</p>
        <p className="mb-2 text-xs text-foreground/70">
          {ETIQUETA_ROL[usuario.rol]}
        </p>
        <div className="mb-2">
          <Notificaciones usuarioId={usuario.id} />
        </div>
        <div className="mb-2">
          <SelectorTema />
        </div>
        <form action={logout}>
          <button type="submit" className="btn btn-secondary w-full py-1 text-sm">
            Cerrar sesión
          </button>
        </form>
      </div>
    </>
  );
}

/**
 * Boton principal de la cabecera, visible solo con el permiso indicado. Lee la
 * sesion, asi que va dentro de su propio Suspense (la pagina puede ser estatica).
 */
export function AccionConPermiso({ permiso, href, label }: { permiso: Permiso; href: string; label: string }) {
  return (
    <Suspense fallback={<span />}>
      <AccionInterna permiso={permiso} href={href} label={label} />
    </Suspense>
  );
}

async function AccionInterna({ permiso, href, label }: { permiso: Permiso; href: string; label: string }) {
  const usuario = await getUsuarioActual();
  if (!tienePermiso(usuario, permiso)) return <span />;
  return (
    <Link href={href} className="btn btn-primary">
      <Plus size={18} aria-hidden="true" /> {label}
    </Link>
  );
}

/** Chat interno (todos) y campanita de los pedidos web (quien ve la bandeja), con sonido y aviso en vivo. */
async function Avisos() {
  const usuario = await getUsuarioActual();
  return (
    <>
      <AvisosChat ruta="/chat" />
      {tienePermiso(usuario, "presupuestos.ver") && <AvisosPedidos />}
    </>
  );
}

/** Logo y entradas del menu lateral de la computadora (el celular usa `PanelMovil`). */
function ContenidoMenu({ active }: { active: string }) {
  return (
    <>
      <div className="border-b border-line bg-logo-plate p-4">
        <Image
          src="/brand/logo-completo.webp"
          alt="GP Bolsas, calidad en bolsas de polietileno"
          width={190}
          height={80}
          priority
          className="mx-auto h-auto w-full max-w-52"
        />
      </div>
      <Suspense fallback={<div className="flex-1" />}>
        <SidebarNav active={active} />
      </Suspense>
    </>
  );
}

/**
 * Menu del celular, como el panel de iPN: barra verde con el logo y las
 * iniciales, el usuario, cuatro tarjetas grandes y los demas accesos directos.
 */
async function PanelMovil({ active }: { active: string }) {
  const usuario = await getUsuarioActual();
  const items = itemsDe(usuario);
  const permitidos = new Set(items.map((i) => i.href));
  const tarjetas = TARJETAS.flatMap((t) => {
    const href = t.hrefs.find((h) => permitidos.has(h));
    return href ? [{ ...t, href }] : [];
  });
  const enTarjetas = new Set(tarjetas.map((t) => t.href));
  const accesos = items.filter((i) => !enTarjetas.has(i.href));

  return (
    <>
      <div className="flex items-center justify-between gap-3 bg-brand py-3 pl-4 pr-14">
        <span className="rounded-btn bg-logo-plate px-2 py-1">
          <Image src="/brand/logo-completo.webp" alt="GP Bolsas" width={120} height={50} className="h-9 w-auto" />
        </span>
        <span className="font-semibold text-white" aria-hidden="true">
          {iniciales(usuario.nombre)}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-6 px-4 py-5">
        <div>
          <p className="text-xs font-semibold text-foreground/70">
            {usuario.rol === "admin" ? "Panel de administración" : ETIQUETA_ROL[usuario.rol]}
          </p>
          <div className="mt-2 flex items-center gap-3">
            <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-surface text-brand">
              <Building2 size={24} aria-hidden="true" />
            </span>
            <p className="min-w-0 break-words text-xl font-bold text-strong">{nombreVisible(usuario.nombre)}</p>
          </div>
        </div>

        <Notificaciones usuarioId={usuario.id} />

        {tarjetas.length > 0 && (
          <section aria-label="Secciones principales">
            <h2 className="mb-3 text-base font-semibold text-strong">Informe general</h2>
            <div className="grid grid-cols-2 gap-3">
              {tarjetas.map((t) => (
                <Link
                  key={t.href}
                  href={t.href}
                  aria-current={t.href === active ? "page" : undefined}
                  className={`flex min-h-32 flex-col justify-between gap-3 rounded-2xl border bg-surface p-4 shadow-sm transition-colors hover:border-brand ${
                    t.href === active ? "border-brand" : "border-line"
                  }`}
                >
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-tint text-brand">
                    <t.icono size={22} aria-hidden="true" />
                  </span>
                  <span className="text-lg font-semibold leading-tight text-strong">{t.label}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        <section aria-label="Accesos directos">
          <h2 className="mb-3 text-base font-semibold text-strong">Accesos directos</h2>
          <div className="flex flex-col gap-3">
            {accesos.map((i) => (
              <Link
                key={i.href}
                href={i.href}
                aria-current={i.href === active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-2xl border bg-surface p-4 shadow-sm transition-colors hover:border-brand ${
                  i.href === active ? "border-brand" : "border-line"
                }`}
              >
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-tint text-brand">
                  <i.icono size={22} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-brand">{i.label}</span>
                  <span className="block text-sm text-foreground/80">{i.detalle}</span>
                </span>
                <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-foreground/50" />
              </Link>
            ))}
          </div>
        </section>

        <div className="flex flex-col gap-3 border-t border-line pt-4 text-sm">
          <SelectorTema />
          <form action={logout}>
            <button type="submit" className="btn btn-secondary w-full">
              Cerrar sesión
            </button>
          </form>
        </div>
      </div>
    </>
  );
}

export function AppShell({
  active,
  title,
  action,
  children,
}: {
  active: string;
  title: string;
  /** Boton de la cabecera; por defecto "Nuevo presupuesto". */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-line bg-tint md:flex">
        <ContenidoMenu active={active} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-4 py-3 md:px-6 md:py-4">
          <div className="flex min-w-0 items-center gap-1">
            <MenuMovil>
              <Suspense fallback={<div className="flex-1" />}>
                <PanelMovil active={active} />
              </Suspense>
            </MenuMovil>
            <h1 className="min-w-0 break-words text-xl">{title}</h1>
          </div>
          <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
            <Suspense fallback={null}>
              <Avisos />
            </Suspense>
            {action ?? <AccionConPermiso permiso="presupuestos.editar" href="/presupuestos/nuevo" label="Nuevo presupuesto" />}
          </div>
        </header>
        <main className="flex-1 bg-surface p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
