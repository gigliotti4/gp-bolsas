/**
 * Prueba el asistente (Gepé) contra Anthropic sin pasar por el sitio: abre una charla en
 * la base local y manda los mensajes en orden, mostrando lo que contesta. "confirmar"
 * como mensaje confirma el ultimo resumen de pedido y "corregir" lo rechaza.
 *
 *   docker compose exec -T -e ASISTENTE_WEB_ACTIVO=1 -e ASISTENTE_AGENTE_ID=agent_... \
 *     -e ASISTENTE_ENTORNO_ID=env_... -e ANTHROPIC_AUTH_TOKEN="$(ant auth print-credentials --access-token)" \
 *     app npx tsx --conditions=react-server --env-file-if-exists=.env.local scripts/probar-asistente.ts "Hola" "..."
 */
import { herramientasAsistente } from "@/lib/asistente-herramientas";
import { asistenteDisponible, correrTurno, crearSesion, type AccionTurno } from "@/lib/asistente-sesion";
import { agregarMensajes, crearConversacion, guardarSesion } from "@/lib/asistente-web-datos";

async function main() {
  const mensajes = process.argv.slice(2);
  if (mensajes.length === 0) throw new Error("Pasá al menos un mensaje.");
  if (!asistenteDisponible()) throw new Error("Faltan ASISTENTE_WEB_ACTIVO=1, ASISTENTE_AGENTE_ID, ASISTENTE_ENTORNO_ID o la credencial.");
  const conv = await crearConversacion("scripts/probar-asistente");
  const sesionId = await crearSesion(conv.id);
  await guardarSesion(conv.id, sesionId);
  console.log(`Charla #${conv.id}, sesion ${sesionId}\n`);
  let ultimoResumen: string | null = null;

  for (const m of mensajes) {
    const accion: AccionTurno =
      (m === "confirmar" || m === "corregir") && ultimoResumen
        ? { tipo: "confirmar", evento: ultimoResumen, aceptar: m === "confirmar" }
        : { tipo: "mensaje", texto: m };
    console.log(`> ${m}`);
    await agregarMensajes(conv.id, [{ rol: accion.tipo === "mensaje" ? "visitante" : "sistema", texto: m }]);
    const inicio = Date.now();
    const r = await correrTurno({
      sesionId,
      accion,
      herramientas: herramientasAsistente({ conversacionId: conv.id, permitirGuardar: () => true }),
      emitir: (s) => {
        if (s.t === "delta") process.stdout.write(s.v);
        else if (s.t === "mensaje") process.stdout.write(`\n[mensaje] ${s.v}\n`);
        else if (s.t === "estado") console.log(`\n[${s.v}]`);
        else if (s.t === "confirmar") {
          ultimoResumen = s.evento;
          console.log(`\n[resumen para confirmar] ${JSON.stringify(s.resumen)}`);
        } else if (s.t === "pedido") console.log(`\n[pedido #${s.numero}]`);
        else if (s.t === "opciones") console.log(`\n[botones] ${s.v.join(" | ")}${s.otra ? ` | (${s.otra})` : ""}`);
      },
    });
    await agregarMensajes(conv.id, r.mensajes.map((texto) => ({ rol: "asistente" as const, texto })));
    console.log(`[fin: ${r.fin}${r.error ? ` (${r.error})` : ""}, ${((Date.now() - inicio) / 1000).toFixed(1)} s]\n`);
  }
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
