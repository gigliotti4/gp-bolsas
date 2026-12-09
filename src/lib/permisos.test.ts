import { describe, expect, it } from "vitest";
import {
  PERMISOS,
  PERMISOS_POR_ROL,
  inicioSegunPermisos,
  permisosAGuardar,
  permisosEfectivos,
  tieneOficina,
} from "./permisos";

describe("permisosEfectivos", () => {
  it("el admin tiene todos, aunque haya algo guardado", () => {
    expect(permisosEfectivos("admin", ["clientes.ver"])).toEqual([...PERMISOS]);
  });
  it("sin guardados usa los del rol", () => {
    expect(permisosEfectivos("vendedor", null)).toEqual([...PERMISOS_POR_ROL.vendedor]);
    expect(permisosEfectivos("operario", undefined)).toEqual(["produccion.tablet"]);
  });
  it("con guardados los respeta y descarta valores desconocidos", () => {
    expect(permisosEfectivos("vendedor", ["clientes.ver", "inventado", 3])).toEqual(["clientes.ver"]);
    expect(permisosEfectivos("operario", [])).toEqual([]);
  });
});

describe("permisosAGuardar", () => {
  it("null cuando coincide con el rol, lista cuando difiere", () => {
    expect(permisosAGuardar("vendedor", [...PERMISOS_POR_ROL.vendedor].reverse())).toBeNull();
    expect(permisosAGuardar("vendedor", ["clientes.ver"])).toEqual(["clientes.ver"]);
    expect(permisosAGuardar("operario", ["produccion.tablet", "ordenes.ver"])).toEqual(["ordenes.ver", "produccion.tablet"]);
    expect(permisosAGuardar("admin", [])).toBeNull();
  });
});

describe("inicio segun permisos", () => {
  it("oficina, tablet o sin acceso", () => {
    expect(tieneOficina(["presupuestos.ver"])).toBe(true);
    expect(tieneOficina(["produccion.tablet"])).toBe(false);
    expect(inicioSegunPermisos(["clientes.ver", "produccion.tablet"])).toBe("/");
    expect(inicioSegunPermisos(["produccion.tablet"])).toBe("/produccion");
    expect(inicioSegunPermisos([])).toBe("/sin-acceso");
  });
});
