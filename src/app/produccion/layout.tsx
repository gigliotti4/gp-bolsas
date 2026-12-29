import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { LogOut, ArrowLeft } from "lucide-react";
import { logout } from "@/app/login/actions";
import { AvisosChat } from "@/components/chat/AvisosChat";
import { SelectorTema } from "@/components/SelectorTema";
import { requerirPermiso } from "@/lib/auth";
import { tieneOficina } from "@/lib/permisos";
import { ETIQUETA_SECTOR } from "@/lib/ot/opciones";
import { AutoRefresh } from "./AutoRefresh";

/** Cabecera de la tablet: sector, usuario y salida. Sin el menu lateral de oficina. */
async function Cabecera() {
  const u = await requerirPermiso("produccion.tablet");
  return (
    <div className="flex min-w-0 items-center gap-2 text-sm sm:gap-3">
      <p className="min-w-0 truncate font-semibold text-strong">
        {u.sector ? ETIQUETA_SECTOR[u.sector] : u.nombre}
      </p>
      <AvisosChat ruta="/produccion/chat" />
      <SelectorTema />
      {tieneOficina(u.permisos) && (
        <Link href="/ordenes" className="btn btn-secondary px-2 py-1 text-sm sm:px-4" title="Oficina" aria-label="Oficina">
          {/* En el celular, solo la flecha: con el texto la cabecera no entra. */}
          <ArrowLeft size={16} aria-hidden="true" /> <span className="hidden sm:inline">Oficina</span>
        </Link>
      )}
      <form action={logout}>
        <button type="submit" className="btn btn-secondary px-2 py-1 text-sm sm:px-4" title="Cerrar sesión" aria-label="Cerrar sesión">
          <LogOut size={16} aria-hidden="true" />
        </button>
      </form>
    </div>
  );
}

export default function ProduccionLayout({ children }: LayoutProps<"/produccion">) {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="flex items-center justify-between gap-2 border-b border-line bg-tint px-4 py-2 sm:gap-4">
        <Link href="/produccion" className="flex shrink-0 items-center gap-3">
          <Image src="/brand/logo-completo.webp" alt="GP Bolsas" width={120} height={50} className="h-8 w-auto rounded-btn sm:h-10 bg-logo-plate p-1" />
          <span className="hidden text-lg font-semibold text-strong sm:inline">Producción</span>
        </Link>
        <Suspense fallback={<span />}>
          <Cabecera />
        </Suspense>
      </header>
      <main className="flex-1 p-4 md:p-6">{children}</main>
      <AutoRefresh />
    </div>
  );
}
