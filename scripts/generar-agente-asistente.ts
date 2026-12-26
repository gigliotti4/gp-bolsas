/**
 * Escribe anthropic/agents/asistente-web.md (la definicion del agente para `ant apply`)
 * desde src/lib/asistente-web.ts. Correrlo despues de tocar los productos, las
 * herramientas o las instrucciones del asistente; despues: `ant apply` (ver README).
 *
 *   npx tsx scripts/generar-agente-asistente.ts
 */
import { writeFileSync } from "node:fs";
import { archivoAgente } from "../src/lib/asistente-web";

const destino = "anthropic/agents/asistente-web.md";
writeFileSync(destino, archivoAgente());
console.log(`Listo: ${destino}`);
