import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { normalizarCodigo } from "@/lib/pantalla";
import { pantallaPorCodigo } from "@/lib/pantallas-datos";
import { ABRIR_ULTIMA, COOKIE_ULTIMA_PANTALLA } from "@/lib/pwa";
import { FormCodigo } from "./FormCodigo";

/**
 * /tv: la tele escribe su codigo y entra a la pantalla de su sector. Sin login.
 * La app instalada abre /tv?abrir=ultima y va directo a la ultima pantalla de ese aparato.
 */
export default function TvPage({ searchParams }: PageProps<"/tv">) {
  return (
    <Suspense fallback={null}>
      <Entrada searchParams={searchParams} />
    </Suspense>
  );
}

async function Entrada({ searchParams }: { searchParams: PageProps<"/tv">["searchParams"] }) {
  const sp = await searchParams;
  // Lo que sigue lee la hora (pantallaPorCodigo anota el acceso): siempre al momento del pedido.
  await connection();
  if (sp.abrir === ABRIR_ULTIMA) {
    const ultima = normalizarCodigo((await cookies()).get(COOKIE_ULTIMA_PANTALLA)?.value ?? "");
    if (ultima && (await pantallaPorCodigo(ultima, new Date()))) redirect(`/tv/${ultima}`);
  }
  const texto = typeof sp.codigo === "string" ? sp.codigo.trim() : "";
  if (!texto) return <FormCodigo titulo="Pantalla de producción" />;
  const codigo = normalizarCodigo(texto);
  if (codigo && (await pantallaPorCodigo(codigo, new Date()))) redirect(`/tv/${codigo}`);
  return (
    <FormCodigo
      titulo="Pantalla de producción"
      valor={texto}
      error="Ese código no es de ninguna pantalla. Revisalo con el encargado: son 10 letras y números, sin 0, 1, O, I ni L."
    />
  );
}
