import { Suspense } from "react";
import { redirect } from "next/navigation";
import { normalizarCodigo } from "@/lib/pantalla";
import { pantallaPorCodigo } from "@/lib/pantallas-datos";
import { FormCodigo } from "./FormCodigo";

/** /tv: la tele escribe su codigo y entra a la pantalla de su sector. Sin login. */
export default function TvPage({ searchParams }: PageProps<"/tv">) {
  return (
    <Suspense fallback={null}>
      <Entrada searchParams={searchParams} />
    </Suspense>
  );
}

async function Entrada({ searchParams }: { searchParams: PageProps<"/tv">["searchParams"] }) {
  const sp = await searchParams;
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
