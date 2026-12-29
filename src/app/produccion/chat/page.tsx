import { Suspense } from "react";
import { Notificaciones } from "@/components/Notificaciones";
import { PantallaChat } from "@/components/chat/PantallaChat";
import { requerirPermiso } from "@/lib/auth";
import { leerIdChat } from "@/lib/chat";

/** El chat interno en la tablet, con la cabecera de produccion. */
export default function ChatTabletPage({ searchParams }: PageProps<"/produccion/chat">) {
  return (
    <Suspense fallback={<p className="text-sm">Cargando el chat…</p>}>
      <Contenido searchParams={searchParams} />
    </Suspense>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/produccion/chat">["searchParams"] }) {
  const usuario = await requerirPermiso("produccion.tablet");
  const con = leerIdChat((await searchParams).con);
  return (
    <div className="flex flex-col gap-4">
      <div className="max-w-xs">
        <Notificaciones usuarioId={usuario.id} />
      </div>
      <PantallaChat key={con ?? "lista"} inicial={con} ruta="/produccion/chat" />
    </div>
  );
}
