import { describe, expect, it } from "vitest";
import {
  PERMISOS,
  PERMISOS_POR_ROL,
  clienteAlAlcance,
  inicioSegunPermisos,
  permisosAGuardar,
  permisosEfectivos,
  presupuestoAlAlcance,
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

describe("alcance sobre clientes", () => {
  const vendedor = { permisos: PERMISOS_POR_ROL.vendedor.filter((p) => p !== "clientes.todos"), vendedorId: 7 };
  const sinVinculo = { permisos: ["clientes.ver" as const], vendedorId: null };

  it("con clientes.todos ve cualquier cliente, tenga o no vendedor", () => {
    const todos = { permisos: ["clientes.ver" as const, "clientes.todos" as const], vendedorId: null };
    expect(clienteAlAlcance(todos, 3)).toBe(true);
    expect(clienteAlAlcance(todos, null)).toBe(true);
  });

  it("sin clientes.todos solo ve los de su vendedor", () => {
    expect(clienteAlAlcance(vendedor, 7)).toBe(true);
    expect(clienteAlAlcance(vendedor, 8)).toBe(false);
    expect(clienteAlAlcance(vendedor, null)).toBe(false);
  });

  it("un usuario sin vendedor vinculado no ve los clientes sin asignar", () => {
    expect(clienteAlAlcance(sinVinculo, null)).toBe(false);
    expect(clienteAlAlcance(sinVinculo, 7)).toBe(false);
  });
});

describe("alcance sobre presupuestos", () => {
  it("sin presupuestos.todos solo los propios", () => {
    const u = { id: 5, permisos: ["presupuestos.ver" as const, "presupuestos.editar" as const] };
    expect(presupuestoAlAlcance(u, 5)).toBe(true);
    expect(presupuestoAlAlcance(u, 6)).toBe(false);
  });

  it("con presupuestos.todos cualquiera", () => {
    expect(presupuestoAlAlcance({ id: 5, permisos: ["presupuestos.todos"] }, 6)).toBe(true);
  });
});

describe("permisos de administracion", () => {
  it("el vendedor no ve las ventas de iPN ni cambia el vendedor del cliente", () => {
    const vendedor = permisosEfectivos("vendedor", null);
    expect(vendedor).not.toContain("ventas");
    expect(vendedor).not.toContain("clientes.vendedor");
    expect(permisosEfectivos("admin", null)).toEqual(expect.arrayContaining(["ventas", "clientes.vendedor"]));
  });
});
