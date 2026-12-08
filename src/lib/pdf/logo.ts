import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";

/** Logo en PNG para react-pdf (no lee webp ni rutas de Windows). */
export function cargarLogo(): Promise<Buffer> {
  return readFile(path.join(process.cwd(), "public", "brand", "logo-completo.png"));
}
