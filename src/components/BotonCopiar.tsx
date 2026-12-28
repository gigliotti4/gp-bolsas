"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { BotonIcono } from "./BotonIcono";

/** Copia un texto al portapapeles (p. ej. para pegarlo en iPN) y muestra un tilde un momento. */
export function BotonCopiar({ texto, titulo }: { texto: string; titulo: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // Sin permiso para el portapapeles: el texto igual se ve en la fila.
    }
  };
  return <BotonIcono icono={copiado ? Check : Copy} titulo={copiado ? "Copiado" : titulo} tono={copiado ? "brand" : "normal"} onClick={copiar} />;
}
