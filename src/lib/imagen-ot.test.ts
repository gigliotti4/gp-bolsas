import { describe, expect, it } from "vitest";
import { IMAGEN_MAX_BYTES, formatoPdf, validarImagen } from "./imagen-ot";

describe("validarImagen", () => {
  it("acepta jpg y png dentro del tope", () => {
    expect(validarImagen({ type: "image/jpeg", size: 1000, name: "a.jpg" })).toBeNull();
    expect(validarImagen({ type: "image/png", size: IMAGEN_MAX_BYTES, name: "a.png" })).toBeNull();
  });

  it("rechaza vacio, otros formatos y archivos grandes", () => {
    expect(validarImagen({ type: "image/jpeg", size: 0, name: "a.jpg" })).toMatch(/Elegí/);
    expect(validarImagen({ type: "image/webp", size: 10, name: "a.webp" })).toMatch(/JPG o PNG/);
    expect(validarImagen({ type: "image/png", size: IMAGEN_MAX_BYTES + 1, name: "a.png" })).toMatch(/máximo/);
  });

  it("mapea el formato del PDF", () => {
    expect(formatoPdf("image/png")).toBe("png");
    expect(formatoPdf("image/jpeg")).toBe("jpg");
  });
});
