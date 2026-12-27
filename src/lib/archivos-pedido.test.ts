import { describe, expect, it } from "vitest";
import { leerArchivosPedido, MAX_BYTES_ARCHIVO, mimeDeContenido, nombreArchivo, pesoLegible } from "./archivos-pedido";

const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = new TextEncoder().encode("RIFF\x10\x00\x00\x00WEBPVP8 ");
const SVG = new TextEncoder().encode('<?xml version="1.0"?>\n<!-- logo -->\n<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>');
const dataUrl = (b: Uint8Array, mime = "image/png") => `data:${mime};base64,${Buffer.from(b).toString("base64")}`;

describe("mimeDeContenido", () => {
  it("reconoce el tipo por el contenido", () => {
    expect(mimeDeContenido(PNG)).toBe("image/png");
    expect(mimeDeContenido(JPG)).toBe("image/jpeg");
    expect(mimeDeContenido(WEBP)).toBe("image/webp");
    expect(mimeDeContenido(SVG)).toBe("image/svg+xml");
    expect(mimeDeContenido(new TextEncoder().encode("\uFEFF<svg viewBox='0 0 1 1'></svg>"))).toBe("image/svg+xml");
  });

  it("no acepta otra cosa aunque se llame .png", () => {
    expect(mimeDeContenido(new TextEncoder().encode("<html><script>alert(1)</script></html>"))).toBeNull();
    expect(mimeDeContenido(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
    expect(mimeDeContenido(new TextEncoder().encode("<svgx></svgx>"))).toBeNull();
  });
});

describe("nombreArchivo", () => {
  it("limpia el nombre y le pone la extension de lo que es", () => {
    expect(nombreArchivo("C:\\Users\\ana\\Logo Tienda Ñandú.PNG", "image/png", "logo")).toBe("Logo-Tienda-Nandu.png");
    expect(nombreArchivo("../../etc/passwd", "image/svg+xml", "logo")).toBe("passwd.svg");
    expect(nombreArchivo("foto.jpeg", "image/webp", "logo")).toBe("foto.webp");
    expect(nombreArchivo(undefined, "image/png", "vista")).toBe("bolsa-con-logo.png");
    expect(nombreArchivo("...", "image/png", "logo")).toBe("logo.png");
  });
});

describe("leerArchivosPedido", () => {
  it("lee el logo y la vista previa", () => {
    const r = leerArchivosPedido({ logo: { nombre: "mi logo.svg", datos: dataUrl(SVG, "image/svg+xml") }, vista: { datos: dataUrl(PNG), detalle: " Bolsa de 40 x 50 cm " } });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.archivos.map((a) => [a.tipo, a.nombre, a.mime, a.detalle])).toEqual([
      ["logo", "mi-logo.svg", "image/svg+xml", null],
      ["vista", "bolsa-con-logo.png", "image/png", "Bolsa de 40 x 50 cm"],
    ]);
    expect(r.archivos[1].bytes).toEqual(PNG);
  });

  it("sin archivos no hay nada que guardar", () => {
    expect(leerArchivosPedido(undefined)).toEqual({ ok: true, archivos: [] });
    expect(leerArchivosPedido({})).toEqual({ ok: true, archivos: [] });
  });

  it("rechaza lo que no es imagen, la vista en SVG, los datos rotos y lo que pesa de mas", () => {
    expect(leerArchivosPedido({ logo: { datos: dataUrl(new TextEncoder().encode("<html></html>")) } })).toMatchObject({ ok: false });
    expect(leerArchivosPedido({ vista: { datos: dataUrl(SVG, "image/svg+xml") } })).toMatchObject({ ok: false });
    expect(leerArchivosPedido({ logo: { datos: "data:image/png;base64,@@@" } })).toMatchObject({ ok: false });
    expect(leerArchivosPedido({ logo: { datos: "https://ejemplo.com/logo.png" } })).toMatchObject({ ok: false });
    expect(leerArchivosPedido({ logo: "no" })).toMatchObject({ ok: false });
    const grande = new Uint8Array(MAX_BYTES_ARCHIVO.vista + 1);
    grande.set(PNG);
    expect(leerArchivosPedido({ vista: { datos: dataUrl(grande) } })).toEqual({ ok: false, error: "El archivo (bolsa con el logo (vista previa)) pesa demasiado." });
  });
});

describe("pesoLegible", () => {
  it("en KB o MB", () => {
    expect(pesoLegible(300)).toBe("1 KB");
    expect(pesoLegible(850 * 1024)).toBe("850 KB");
    expect(pesoLegible(1.25 * 1024 * 1024)).toBe("1,3 MB");
  });
});
