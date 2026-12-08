import { segmentos } from "@/lib/buscar-texto";

/** Texto con las coincidencias de `q` resaltadas. Sirve en servidor y cliente. */
export function Resaltar({ texto, q }: { texto: string | null | undefined; q: string }) {
  if (!texto) return null;
  if (!q.trim()) return <>{texto}</>;
  return (
    <>
      {segmentos(texto, q).map((s, i) =>
        s.marcado ? (
          <mark key={i} className="rounded-sm bg-accent/30 text-inherit">
            {s.texto}
          </mark>
        ) : (
          <span key={i}>{s.texto}</span>
        ),
      )}
    </>
  );
}
