import { describe, expect, it } from "vitest";
import { ARCHIVO_OT_MAX_BYTES, mimeDeContenido, nombreDescarga, validarArchivoOt } from "./archivo-ot";

describe("archivos de la OT", () => {
  it("reconoce PDF, PNG y JPG por el contenido", () => {
    expect(mimeDeContenido(new TextEncoder().encode("%PDF-1.7\n"))).toBe("application/pdf");
    expect(mimeDeContenido(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(mimeDeContenido(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  });
  it("rechaza lo demas aunque se llame .pdf", () => {
    expect(mimeDeContenido(new TextEncoder().encode("<html><script>"))).toBeNull();
    expect(mimeDeContenido(new Uint8Array([]))).toBeNull();
  });
  it("valida vacio y tamaño", () => {
    expect(validarArchivoOt({ size: 0, name: "a.pdf" })).toMatch(/Elegí/);
    expect(validarArchivoOt({ size: ARCHIVO_OT_MAX_BYTES + 1, name: "a.pdf" })).toMatch(/máximo/);
    expect(validarArchivoOt({ size: 1000, name: "a.pdf" })).toBeNull();
  });
  it("arma un nombre de descarga sin caracteres raros", () => {
    expect(nombreDescarga("12-071--582-Milofi-01.pdf")).toBe("12-071--582-Milofi-01.pdf");
    expect(nombreDescarga('OT "nueva"; x.pdf')).toBe("OT_nueva_x.pdf");
  });
});
