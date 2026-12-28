import { Suspense } from "react";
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
  await requerirPermiso("produccion.tablet");
  const con = leerIdChat((await searchParams).con);
  return <PantallaChat key={con ?? "lista"} inicial={con} ruta="/produccion/chat" />;
}
