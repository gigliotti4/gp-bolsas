import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ETIQUETA_ROL, requerirOficina } from "@/lib/auth";
import { logout } from "@/app/login/actions";
import { Plus } from "lucide-react";
import { SelectorTema } from "./SelectorTema";

const NAV = [
  { href: "/", label: "Inicio" },
  { href: "/presupuestos", label: "Presupuestos" },
  { href: "/ordenes", label: "Órdenes de trabajo", soloAdmin: true },
  { href: "/clientes", label: "Clientes" },
  { href: "/articulos", label: "Artículos (iPN)" },
  { href: "/vendedores", label: "Vendedores", soloAdmin: true },
  { href: "/parametros", label: "Parámetros y costos", soloAdmin: true },
  { href: "/usuarios", label: "Usuarios", soloAdmin: true },
  { href: "/produccion", label: "Producción (tablet)", soloAdmin: true },
];

function claseItem(activo: boolean) {
  return (
    "rounded-btn px-3 py-2 text-sm font-semibold transition-colors " +
    (activo ? "bg-brand text-white" : "text-foreground hover:bg-surface hover:text-brand")
  );
}

/** Menu lateral: el rol sale de la sesion, asi que se transmite en streaming. */
async function SidebarNav({ active }: { active: string }) {
  const usuario = await requerirOficina();
  const items = NAV.filter((i) => !i.soloAdmin || usuario.rol === "admin");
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
        <header className="flex items-center justify-between border-b border-line px-6 py-4">
          <h1 className="text-xl">{title}</h1>
          {action ?? (
            <Link href="/presupuestos/nuevo" className="btn btn-primary">
              <Plus size={18} aria-hidden="true" /> Nuevo presupuesto
            </Link>
          )}
        </header>
        <main className="flex-1 bg-surface p-6">{children}</main>
      </div>
    </div>
  );
}
