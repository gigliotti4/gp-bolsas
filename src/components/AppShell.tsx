import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ETIQUETA_ROL, getUsuarioActual, tienePermiso } from "@/lib/auth";
import type { Permiso } from "@/lib/permisos";
import { logout } from "@/app/login/actions";
import { LogOut, Plus } from "lucide-react";
import { AccesosDirectos, EncabezadoUsuario, TarjetasPrincipales, iniciales, itemsDe, nombreVisible } from "./PanelAccesos";
import { BotonAchicarMenu } from "./BotonAchicarMenu";
import { MenuMovil } from "./MenuMovil";
import { Notificaciones } from "./Notificaciones";
import { SelectorTema } from "./SelectorTema";
import { AvisosPedidos } from "./AvisosPedidos";
import { AvisosChat } from "./chat/AvisosChat";

function claseItem(activo: boolean) {
  return (
    "flex items-center gap-3 rounded-btn px-3 py-2 text-sm font-semibold transition-colors menu-chico:justify-center menu-chico:px-0 " +
    (activo ? "bg-brand text-white" : "text-foreground hover:bg-surface hover:text-brand")
  );
}

/**
 * Menu lateral: el rol sale de la sesion, asi que se transmite en streaming. Achicado
 * (`data-menu="chico"` en `<html>`, `BotonAchicarMenu`) quedan solo los iconos, con el
 * nombre al pasar el mouse.
 */
async function SidebarNav({ active }: { active: string }) {
  const usuario = await getUsuarioActual();
  const items = itemsDe(usuario);
  return (
    <>
      <nav className="flex flex-1 flex-col gap-1 p-3 menu-chico:px-2">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            title={item.label}
            aria-current={item.href === active ? "page" : undefined}
            className={claseItem(item.href === active)}
          >
            <item.icono size={18} aria-hidden="true" className="shrink-0" />
            <span className="truncate menu-chico:sr-only">{item.label}</span>
          </Link>
        ))}
      </nav>
      <div className="border-t border-line p-3 text-sm menu-chico:hidden">
        <p className="truncate font-semibold text-strong">{nombreVisible(usuario.nombre)}</p>
        <p className="mb-2 text-xs text-foreground/70">{ETIQUETA_ROL[usuario.rol]}</p>
        <div className="mb-2">
          <Notificaciones usuarioId={usuario.id} />
        </div>
        <div className="mb-2">
          <SelectorTema />
        </div>
        <form action={logout}>
          <button type="submit" className="btn btn-secondary w-full py-1 text-sm">
            <LogOut size={16} aria-hidden="true" /> Cerrar sesión
          </button>
        </form>
      </div>
      <div className="hidden flex-col items-center gap-2 border-t border-line py-3 menu-chico:flex">
        <span
          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-brand text-xs font-semibold text-white"
          title={`${nombreVisible(usuario.nombre)} · ${ETIQUETA_ROL[usuario.rol]}`}
        >
          {iniciales(usuario.nombre)}
        </span>
        <form action={logout}>
          <button
            type="submit"
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="inline-flex h-9 w-9 items-center justify-center rounded-btn text-foreground hover:bg-surface hover:text-danger"
          >
            <LogOut size={18} aria-hidden="true" />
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
    // En el celular solo el "+": con el texto, la cabecera no entra en una linea.
    <Link href={href} className="btn btn-primary max-sm:h-11 max-sm:w-11 max-sm:p-0" title={label} aria-label={label}>
      <Plus size={18} aria-hidden="true" /> <span className="max-sm:sr-only">{label}</span>
    </Link>
  );
}

/** Chat interno (todos: el globo flotante abajo a la derecha) y campanita de los pedidos web (quien ve la bandeja), con sonido y aviso en vivo. */
async function Avisos() {
  const usuario = await getUsuarioActual();
  return (
    <>
      <AvisosChat ruta="/chat" flotante />
      {tienePermiso(usuario, "presupuestos.ver") && <AvisosPedidos />}
    </>
  );
}

/** Logo y entradas del menu lateral de la computadora (el celular usa `PanelMovil`). */
function ContenidoMenu({ active }: { active: string }) {
  return (
    <>
      <div className="border-b border-line bg-logo-plate p-4 menu-chico:p-2">
        <Image
          src="/brand/logo-completo.webp"
          alt="GP Bolsas, calidad en bolsas de polietileno"
          width={190}
          height={80}
          priority
          className="mx-auto h-auto w-full max-w-52 menu-chico:hidden"
        />
        <Image
          src="/pwa/icono-192.png"
          alt="GP Bolsas"
          width={48}
          height={48}
          className="mx-auto hidden h-11 w-11 menu-chico:block"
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
        <EncabezadoUsuario usuario={usuario} />
        <Notificaciones usuarioId={usuario.id} />
        <TarjetasPrincipales usuario={usuario} active={active} />
        <AccesosDirectos usuario={usuario} active={active} />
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
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-line bg-tint transition-[width] md:flex menu-chico:w-16">
        <ContenidoMenu active={active} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* En el celular no se parte en dos renglones: el titulo se achica y, si hace falta, baja de linea. */}
        <header className="flex items-center justify-between gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:flex-wrap sm:gap-x-4 md:px-6 md:py-4">
          <div className="flex min-w-0 flex-1 items-center gap-1 sm:flex-initial">
            <MenuMovil>
              <Suspense fallback={<div className="flex-1" />}>
                <PanelMovil active={active} />
              </Suspense>
            </MenuMovil>
            <BotonAchicarMenu />
            <h1 className="min-w-0 break-words text-lg leading-tight sm:text-xl">{title}</h1>
          </div>
          <div className="ml-auto flex shrink-0 items-center justify-end gap-2 sm:flex-wrap sm:gap-3">
            <Suspense fallback={null}>
              <Avisos />
            </Suspense>
            {action ?? <AccionConPermiso permiso="presupuestos.editar" href="/presupuestos/nuevo" label="Nuevo presupuesto" />}
          </div>
        </header>
        {/* Abajo deja lugar para el globo del chat, que flota sobre el final de la pagina (no en la del chat, que no lo tiene). */}
        <main className="flex-1 bg-surface p-4 pb-24 md:p-6 md:pb-24 has-[[data-pantalla-chat]]:pb-4 md:has-[[data-pantalla-chat]]:pb-6">{children}</main>
      </div>
    </div>
  );
}
