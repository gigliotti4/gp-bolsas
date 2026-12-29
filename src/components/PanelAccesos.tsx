import Link from "next/link";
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
  LayoutDashboard,
  Package,
  ReceiptText,
  SlidersHorizontal,
  SquareKanban,
  Tablet,
  UserCheck,
  UserCog,
  Users,
} from "lucide-react";
import { ETIQUETA_ROL, tienePermiso, type UsuarioSesion } from "@/lib/auth";
import type { Permiso } from "@/lib/permisos";

/**
 * Secciones del sistema: el menu lateral, el menu del celular y el Dashboard salen de aca.
 * Cada entrada pide un permiso (`src/lib/permisos.ts`); Usuarios es solo del admin.
 */

export type Icono = typeof LayoutDashboard;

/** Cada entrada pide un permiso (`src/lib/permisos.ts`); Usuarios es solo del admin. */
export const NAV: { href: string; label: string; permiso?: Permiso; soloAdmin?: boolean; icono: Icono; detalle: string }[] = [
  { href: "/", label: "Dashboard", icono: LayoutDashboard, detalle: "Lo que hay para hacer hoy y los accesos a todo." },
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
export const TARJETAS: { label: string; icono: Icono; hrefs: string[] }[] = [
  { label: "Clientes", icono: Users, hrefs: ["/clientes"] },
  { label: "Notas de venta", icono: ReceiptText, hrefs: ["/notas-venta"] },
  { label: "Producción", icono: Factory, hrefs: ["/tablero", "/produccion"] },
  { label: "Presupuestos", icono: Calculator, hrefs: ["/presupuestos"] },
];

export function itemsDe(usuario: UsuarioSesion) {
  return NAV.filter((i) => (i.soloAdmin ? usuario.rol === "admin" : !i.permiso || tienePermiso(usuario, i.permiso)));
}

/** "Ugarteche, Mauro" -> "Mauro Ugarteche". */
export function nombreVisible(nombre: string): string {
  const coma = nombre.indexOf(",");
  return coma < 0 ? nombre : `${nombre.slice(coma + 1).trim()} ${nombre.slice(0, coma).trim()}`.trim();
}

export function iniciales(nombre: string): string {
  return nombreVisible(nombre)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}


/** "Panel de administracion" (o el rol) y el nombre, como arriba del menu del celular. */
export function EncabezadoUsuario({ usuario }: { usuario: UsuarioSesion }) {
  return (
    <div>
      <p className="text-xs font-semibold text-foreground/70">
        {usuario.rol === "admin" ? "Panel de administración" : ETIQUETA_ROL[usuario.rol]}
      </p>
      <div className="mt-2 flex items-center gap-3">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-tint text-brand">
          <Building2 size={24} aria-hidden="true" />
        </span>
        <p className="min-w-0 break-words text-xl font-bold text-strong">{nombreVisible(usuario.nombre)}</p>
      </div>
    </div>
  );
}

/** Las tarjetas grandes y los demas accesos que puede abrir el usuario (sin `excluir`). */
export function accesosDe(usuario: UsuarioSesion, excluir?: string) {
  const items = itemsDe(usuario).filter((i) => i.href !== excluir);
  const permitidos = new Set(items.map((i) => i.href));
  const tarjetas = TARJETAS.flatMap((t) => {
    const href = t.hrefs.find((h) => permitidos.has(h));
    return href ? [{ ...t, href }] : [];
  });
  const enTarjetas = new Set(tarjetas.map((t) => t.href));
  return { tarjetas, accesos: items.filter((i) => !enTarjetas.has(i.href)) };
}

/** "Informe general": las cuatro tarjetas grandes. `columnas`: clases de la grilla. */
export function TarjetasPrincipales({
  usuario,
  active,
  excluir,
  columnas = "grid-cols-2",
}: {
  usuario: UsuarioSesion;
  active?: string;
  excluir?: string;
  columnas?: string;
}) {
  const { tarjetas } = accesosDe(usuario, excluir);
  if (tarjetas.length === 0) return null;
  return (
    <section aria-label="Secciones principales">
      <h2 className="mb-3 text-base font-semibold text-strong">Informe general</h2>
      <div className={`grid gap-3 ${columnas}`}>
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
  );
}

/** "Accesos directos": las demas secciones con icono y para que sirven. */
export function AccesosDirectos({
  usuario,
  active,
  excluir,
  columnas = "grid-cols-1",
  compacto = false,
}: {
  usuario: UsuarioSesion;
  active?: string;
  excluir?: string;
  columnas?: string;
  /** En el celular, cuadros chicos de a dos (solo icono y nombre), para que no ocupen toda la pantalla. */
  compacto?: boolean;
}) {
  const { accesos } = accesosDe(usuario, excluir);
  if (accesos.length === 0) return null;
  return (
    <section aria-label="Accesos directos">
      <h2 className="mb-3 text-base font-semibold text-strong">Accesos directos</h2>
      <div className={`grid gap-3 ${columnas}`}>
        {accesos.map((i) => (
          <Link
            key={i.href}
            href={i.href}
            aria-current={i.href === active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-2xl border bg-surface shadow-sm transition-colors hover:border-brand ${
              compacto ? "p-3 sm:p-4" : "p-4"
            } ${i.href === active ? "border-brand" : "border-line"}`}
          >
            <span
              className={`inline-flex shrink-0 items-center justify-center rounded-xl bg-tint text-brand ${
                compacto ? "h-9 w-9 sm:h-11 sm:w-11" : "h-11 w-11"
              }`}
            >
              <i.icono size={22} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className={`block font-semibold text-brand ${compacto ? "text-sm leading-tight sm:text-base" : ""}`}>{i.label}</span>
              <span className={`text-sm text-foreground/80 ${compacto ? "hidden sm:block" : "block"}`}>{i.detalle}</span>
            </span>
            <ArrowRight size={18} aria-hidden="true" className={`shrink-0 text-foreground/50 ${compacto ? "hidden sm:block" : ""}`} />
          </Link>
        ))}
      </div>
    </section>
  );
}
