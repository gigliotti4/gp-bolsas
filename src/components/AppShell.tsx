import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ETIQUETA_ROL, getUsuarioActual, tienePermiso } from "@/lib/auth";
import type { Permiso } from "@/lib/permisos";
import { logout } from "@/app/login/actions";
import { Plus } from "lucide-react";
import { SelectorTema } from "./SelectorTema";
import { AvisosPedidos } from "./AvisosPedidos";
import { AvisosChat } from "./chat/AvisosChat";

/** Cada entrada pide un permiso (`src/lib/permisos.ts`); Usuarios es solo del admin. */
const NAV: { href: string; label: string; permiso?: Permiso; soloAdmin?: boolean }[] = [
  { href: "/", label: "Inicio" },
  { href: "/chat", label: "Chat" },
  { href: "/presupuestos", label: "Presupuestos", permiso: "presupuestos.ver" },
  { href: "/notas-venta", label: "Notas de venta", permiso: "presupuestos.ver" },
  { href: "/ordenes", label: "Órdenes de trabajo", permiso: "ordenes.ver" },
  { href: "/tablero", label: "Tablero de OT", permiso: "ordenes.ver" },
  { href: "/clientes", label: "Clientes", permiso: "clientes.ver" },
  { href: "/articulos", label: "Artículos (iPN)", permiso: "articulos.ver" },
  { href: "/ventas", label: "Ventas (iPN)", permiso: "ventas" },
  { href: "/vendedores", label: "Vendedores", permiso: "vendedores" },
  { href: "/parametros", label: "Parámetros y costos", permiso: "parametros" },
  { href: "/actividad", label: "Actividad", permiso: "actividad" },
  { href: "/usuarios", label: "Usuarios", soloAdmin: true },
  { href: "/control", label: "Control de producción", permiso: "produccion.control" },
  { href: "/maquinas", label: "Máquinas y personal", permiso: "produccion.control" },
  { href: "/produccion", label: "Producción (tablet)", permiso: "produccion.tablet" },
];

function claseItem(activo: boolean) {
  return (
    "rounded-btn px-3 py-2 text-sm font-semibold transition-colors " +
    (activo ? "bg-brand text-white" : "text-foreground hover:bg-surface hover:text-brand")
  );
}

/** Menu lateral: el rol sale de la sesion, asi que se transmite en streaming. */
async function SidebarNav({ active }: { active: string }) {
  const usuario = await getUsuarioActual();
  const items = NAV.filter((i) => (i.soloAdmin ? usuario.rol === "admin" : !i.permiso || tienePermiso(usuario, i.permiso)));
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
        <div className="border-b border-line bg-logo-plate p-4">
          <Image
            src="/brand/logo-completo.webp"
            alt="GP Bolsas, calidad en bolsas de polietileno"
            width={190}
            height={80}
            priority
            className="h-auto w-full"
          />
        </div>
        <Suspense fallback={<div className="flex-1" />}>
          <SidebarNav active={active} />
        </Suspense>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-line px-6 py-4">
          <h1 className="text-xl">{title}</h1>
          <div className="flex items-center gap-3">
            <Suspense fallback={null}>
              <Avisos />
            </Suspense>
            {action ?? <AccionConPermiso permiso="presupuestos.editar" href="/presupuestos/nuevo" label="Nuevo presupuesto" />}
          </div>
        </header>
        <main className="flex-1 bg-surface p-6">{children}</main>
      </div>
    </div>
  );
}
