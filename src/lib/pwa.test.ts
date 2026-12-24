import { describe, expect, it } from "vitest";
import { ABRIR_ULTIMA, MANIFEST_SISTEMA, MANIFEST_TV } from "./pwa";

const dentroDelAlcance = (m: typeof MANIFEST_SISTEMA) => {
  const base = new URL("https://gp.example");
  const inicio = new URL(m.start_url ?? "/", base).pathname;
  const alcance = new URL(m.scope ?? "/", base).pathname;
  return inicio === alcance || inicio.startsWith(alcance.endsWith("/") ? alcance : `${alcance}/`);
};

describe("manifests de la app", () => {
  it.each([
    ["sistema", MANIFEST_SISTEMA],
    ["teles", MANIFEST_TV],
  ])("%s: se puede instalar (nombre, inicio dentro del alcance, iconos de 192 y 512)", (_n, m) => {
    expect(m.name).toBeTruthy();
    expect(m.short_name).toBeTruthy();
    expect(dentroDelAlcance(m)).toBe(true);
    const tamanos = (m.icons ?? []).filter((i) => i.purpose !== "maskable").map((i) => i.sizes);
    expect(tamanos).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect((m.icons ?? []).some((i) => i.purpose === "maskable")).toBe(true);
  });

  it("el sistema abre en el inicio de cada usuario, con la barra del sistema operativo", () => {
    expect(MANIFEST_SISTEMA.start_url).toBe("/");
    expect(MANIFEST_SISTEMA.display).toBe("standalone");
  });

  it("las teles van a pantalla completa y abren la ultima pantalla del aparato", () => {
    expect(MANIFEST_TV.display).toBe("fullscreen");
    expect(MANIFEST_TV.scope).toBe("/tv");
    expect(MANIFEST_TV.start_url).toBe(`/tv?abrir=${ABRIR_ULTIMA}`);
    // Ids distintos: el aparato las trata como dos apps aunque esten en el mismo sitio.
    expect(MANIFEST_TV.id).not.toBe(MANIFEST_SISTEMA.id);
  });
});
