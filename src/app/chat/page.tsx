import { redirect } from "next/navigation";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { PantallaChat } from "@/components/chat/PantallaChat";
import { getUsuarioActual } from "@/lib/auth";
import { leerIdChat } from "@/lib/chat";
import { tieneOficina } from "@/lib/permisos";

export default function ChatPage({ searchParams }: PageProps<"/chat">) {
  return (
    <AppShell active="/chat" title="Chat" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando el chat…</p>}>
        <Contenido searchParams={searchParams} />
      </Suspense>
    </AppShell>
  );
}

async function Contenido({ searchParams }: { searchParams: PageProps<"/chat">["searchParams"] }) {
  const usuario = await getUsuarioActual();
  // Quien solo tiene la tablet lo usa con la cabecera de produccion.
  if (!tieneOficina(usuario.permisos) && usuario.permisos.includes("produccion.tablet")) redirect("/produccion/chat");
  const con = leerIdChat((await searchParams).con);
  return <PantallaChat key={con ?? "lista"} inicial={con} ruta="/chat" />;
}
