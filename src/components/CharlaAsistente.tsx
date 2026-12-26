import type { AsistenteMensaje } from "@/db/schema";
import { NOMBRE_ASISTENTE } from "@/lib/asistente-web";

const hora = new Intl.DateTimeFormat("es-AR", { timeStyle: "short", timeZone: "America/Argentina/Buenos_Aires" });

const ETIQUETA = { visitante: "Visitante", asistente: NOMBRE_ASISTENTE, sistema: "Sistema" } as const;

/** Lo que se dijo en una charla del asistente del sitio, en orden. */
export function CharlaAsistente({ mensajes }: { mensajes: AsistenteMensaje[] }) {
  if (mensajes.length === 0) return <p className="text-xs">Sin mensajes guardados.</p>;
  return (
    <ol className="grid gap-2">
      {mensajes.map((m) => (
        <li
          key={m.id}
          className={
            m.rol === "visitante"
              ? "rounded-btn bg-tint px-3 py-2"
              : m.rol === "asistente"
                ? "rounded-btn border border-line px-3 py-2"
                : "px-3 text-xs italic"
          }
        >
          <p className="text-xs font-semibold">
            {ETIQUETA[m.rol]} · {hora.format(m.creadoEn)}
          </p>
          <p className="whitespace-pre-line">{m.texto}</p>
        </li>
      ))}
    </ol>
  );
}
