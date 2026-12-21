"use client";

import { useEffect } from "react";

/**
 * Si la pantalla no se pudo armar (p. ej. la base no respondio), la tele no puede
 * apretar "reintentar": lo hace sola cada 30 segundos.
 */
export default function ErrorPantalla({ retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    const id = setInterval(() => retry(), 30_000);
    return () => clearInterval(id);
  }, [retry]);
  return (
    <main className="m-auto max-w-[50rem] p-[2rem] text-center">
      <p className="text-[2.2rem] font-bold text-strong">No se pudo cargar la pantalla</p>
      <p className="mt-[1rem] text-[1.3rem]">Se vuelve a intentar sola cada 30 segundos.</p>
    </main>
  );
}
