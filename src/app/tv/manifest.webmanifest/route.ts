import { MANIFEST_TV } from "@/lib/pwa";

/**
 * Manifest de la app de las teles (src/lib/pwa.ts): a pantalla completa y abre la
 * ultima pantalla usada en ese aparato. Publico, como todo /tv.
 */
export function GET() {
  return new Response(JSON.stringify(MANIFEST_TV), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
