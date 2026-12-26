import Link from "next/link";
import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { CharlaAsistente } from "@/components/CharlaAsistente";
import { NOMBRE_ASISTENTE } from "@/lib/asistente-web";
import { listarConversaciones, mensajesDeConversaciones } from "@/lib/asistente-web-datos";
import { requerirPermiso } from "@/lib/auth";

export default function CharlasAsistentePage() {
  return (
    <AppShell active="/presupuestos" title={`Charlas con ${NOMBRE_ASISTENTE}`}>
      <Suspense fallback={<p className="text-sm">Cargando charlas…</p>}>
        <Lista />
      </Suspense>
    </AppShell>
  );
}

const fecha = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Argentina/Buenos_Aires",
});

const CIERRE: Record<string, string> = { presupuesto: "llegó al tope de gasto", terminada: "sesión terminada" };

async function Lista() {
  await requerirPermiso("presupuestos.ver");
  const charlas = await listarConversaciones(100);
  const mensajes = await mensajesDeConversaciones(charlas.map((c) => c.id));

  return (
    <>
      <p className="mb-4 text-sm">
        Las últimas 100 charlas con {NOMBRE_ASISTENTE}, el asistente del chat de gpbolsas.com.ar, con lo que preguntó cada visitante. Las que terminaron en un
        pedido también están en la{" "}
        <Link href="/presupuestos/web" className="font-semibold text-brand hover:underline">
          bandeja de pedidos web
        </Link>
        .
      </p>
      {charlas.length === 0 ? (
        <p className="rounded-btn border border-line p-6 text-sm">Todavía no hay charlas.</p>
      ) : (
        <ul className="grid gap-3">
          {charlas.map((c) => {
            const lista = mensajes.get(c.id) ?? [];
            const primera = lista.find((m) => m.rol === "visitante")?.texto ?? "";
            return (
              <li key={c.id} className="rounded-btn border border-line p-4 text-sm">
                <details>
                  <summary className="cursor-pointer">
                    <span className="font-semibold text-strong">#{c.id}</span> · {fecha.format(c.actualizadoEn)} · {c.mensajes}{" "}
                    mensaje{c.mensajes === 1 ? "" : "s"}
                    {c.pedidos > 0 && ` · ${c.pedidos} pedido${c.pedidos === 1 ? "" : "s"}`}
                    {c.cierre && ` · ${CIERRE[c.cierre] ?? c.cierre}`}
                    <span className="block truncate text-xs">{primera}</span>
                  </summary>
                  <div className="mt-3">
                    {c.pagina && <p className="mb-2 text-xs">Desde {c.pagina}</p>}
                    <CharlaAsistente mensajes={lista} />
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
