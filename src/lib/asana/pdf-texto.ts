import "server-only";
import { getDocumentProxy } from "unpdf";

/**
 * Texto de la primera hoja del PDF de la OT de Asana, en renglones y en el orden
 * en que esta escrito (como `pdftotext -raw`), que es lo que lee `leerPdf`.
 */
export async function textoDePdf(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes), { verbosity: 0 });
  try {
    const { items } = await (await pdf.getPage(1)).getTextContent();
    let texto = "";
    let y: number | null = null;
    for (const it of items as { str?: string; transform?: number[]; hasEOL?: boolean }[]) {
      if (typeof it.str !== "string" || !it.transform) continue;
      const nuevaY = it.transform[5];
      if (y !== null && Math.abs(nuevaY - y) > 2) texto += "\n";
      else if (texto && !/[ \n]$/.test(texto)) texto += " ";
      texto += it.str;
      y = nuevaY;
      if (it.hasEOL) {
        texto += "\n";
        y = null;
      }
    }
    return texto;
  } finally {
    await pdf.cleanup();
  }
}
