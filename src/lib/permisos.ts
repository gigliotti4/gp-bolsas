/**
 * Permisos por usuario. Sin dependencias: lo comparten el servidor (auth, paginas,
 * acciones) y el navegador (formulario de usuarios).
 *
 * Cada rol trae permisos por defecto; el admin puede ajustarlos usuario por usuario
 * en /usuarios (`usuarios.permisos`; null = los del rol). El administrador siempre
 * tiene todos y no se le pueden quitar.
 */
export const PERMISOS = [
  "presupuestos.ver",
  "presupuestos.todos",
  "presupuestos.editar",
  "clientes.ver",
  "clientes.todos",
  "clientes.editar",
  "clientes.vendedor",
  "articulos.ver",
  "ordenes.ver",
  "ordenes.editar",
  "facturacion",
  "ventas",
  "produccion.tablet",
  "produccion.control",
  "vendedores",
  "parametros",
  "actividad",
] as const;

export type Permiso = (typeof PERMISOS)[number];

export type GrupoPermiso = "Presupuestos" | "Clientes" | "Artículos" | "Órdenes de trabajo" | "Producción" | "Administración";

/** Texto para el admin y grupo en el que se muestra. */
export const DETALLE_PERMISO: Record<Permiso, { etiqueta: string; grupo: GrupoPermiso }> = {
  "presupuestos.ver": { etiqueta: "Ver presupuestos", grupo: "Presupuestos" },
  "presupuestos.todos": { etiqueta: "Ver los de todos los vendedores (sin esto, solo los propios)", grupo: "Presupuestos" },
  "presupuestos.editar": { etiqueta: "Crear, editar y cambiar el estado", grupo: "Presupuestos" },
  "clientes.ver": { etiqueta: "Ver clientes", grupo: "Clientes" },
  "clientes.todos": { etiqueta: "Ver los de todos los vendedores (sin esto, solo los asignados)", grupo: "Clientes" },
  "clientes.editar": { etiqueta: "Crear y editar clientes", grupo: "Clientes" },
  "clientes.vendedor": { etiqueta: "Cambiar el vendedor asignado (sin esto, el cliente nuevo queda con el vendedor del usuario)", grupo: "Clientes" },
  "articulos.ver": { etiqueta: "Ver el catálogo de iPN", grupo: "Artículos" },
  "ordenes.ver": { etiqueta: "Ver órdenes de trabajo y sus PDF", grupo: "Órdenes de trabajo" },
  "ordenes.editar": { etiqueta: "Crear y editar OT, pasar a producción, supervisar las etapas", grupo: "Órdenes de trabajo" },
  facturacion: { etiqueta: "Registrar facturas y remitos", grupo: "Órdenes de trabajo" },
  ventas: { etiqueta: "Ver el historial de ventas de iPN", grupo: "Administración" },
  "produccion.tablet": { etiqueta: "Usar la tablet de producción", grupo: "Producción" },
  "produccion.control": { etiqueta: "Control de producción: tablero, máquinas y personal de la planta", grupo: "Producción" },
  vendedores: { etiqueta: "Vendedores, comisiones y ver la comisión de cada presupuesto", grupo: "Administración" },
  parametros: { etiqueta: "Parámetros y costos", grupo: "Administración" },
  actividad: { etiqueta: "Ver la actividad de los usuarios (historial de presupuestos y OT)", grupo: "Administración" },
};

export const GRUPOS_PERMISO: GrupoPermiso[] = ["Presupuestos", "Clientes", "Artículos", "Órdenes de trabajo", "Producción", "Administración"];

export type RolPermisos = "admin" | "vendedor" | "operario";

/** Lo que tiene cada rol si el admin no ajusta nada. Es el comportamiento historico de la app. */
export const PERMISOS_POR_ROL: Record<RolPermisos, readonly Permiso[]> = {
  admin: PERMISOS,
  vendedor: ["presupuestos.ver", "presupuestos.todos", "presupuestos.editar", "clientes.ver", "clientes.todos", "clientes.editar", "articulos.ver"],
  operario: ["produccion.tablet"],
};

export function esPermiso(valor: unknown): valor is Permiso {
  return typeof valor === "string" && (PERMISOS as readonly string[]).includes(valor);
}

/**
 * Permisos con los que opera un usuario: todos si es admin; si no, los guardados
 * (filtrando valores desconocidos) o, sin guardados, los del rol.
 */
export function permisosEfectivos(rol: RolPermisos, guardados: readonly unknown[] | null | undefined): Permiso[] {
  if (rol === "admin") return [...PERMISOS];
  if (guardados == null) return [...PERMISOS_POR_ROL[rol]];
  return PERMISOS.filter((p) => guardados.includes(p));
}

/** Lo que se guarda en la base: null si coincide con el rol (asi un cambio futuro del rol lo alcanza). */
export function permisosAGuardar(rol: RolPermisos, elegidos: readonly Permiso[]): Permiso[] | null {
  if (rol === "admin") return null;
  const limpios = PERMISOS.filter((p) => elegidos.includes(p));
  const base = PERMISOS_POR_ROL[rol];
  const iguales = limpios.length === base.length && base.every((p) => limpios.includes(p));
  return iguales ? null : limpios;
}

/** Permisos que dan acceso a la oficina (menu lateral). Sin ninguno, el usuario va a la tablet o a "sin acceso". */
const DE_OFICINA: readonly Permiso[] = ["presupuestos.ver", "clientes.ver", "articulos.ver", "ordenes.ver", "ventas", "vendedores", "parametros", "actividad", "produccion.control"];

export function tieneOficina(permisos: readonly Permiso[]): boolean {
  return DE_OFICINA.some((p) => permisos.includes(p));
}

/** Pantalla de inicio: la oficina si puede entrar; si no, la tablet; si no tiene nada, /sin-acceso. */
export function inicioSegunPermisos(permisos: readonly Permiso[]): string {
  if (tieneOficina(permisos)) return "/";
  if (permisos.includes("produccion.tablet")) return "/produccion";
  return "/sin-acceso";
}

/**
 * Alcance sobre clientes: con "clientes.todos" se ven todos; sin el, solo los
 * asignados al vendedor vinculado al usuario. Un usuario sin vendedor vinculado
 * no ve ninguno (un cliente sin vendedor no "coincide" con un usuario sin vinculo).
 */
export function clienteAlAlcance(
  usuario: { permisos: readonly Permiso[]; vendedorId: number | null },
  vendedorDelCliente: number | null,
): boolean {
  if (usuario.permisos.includes("clientes.todos")) return true;
  return usuario.vendedorId !== null && vendedorDelCliente === usuario.vendedorId;
}

/** Alcance sobre presupuestos: con "presupuestos.todos" todos; sin el, solo los que creo el usuario. */
export function presupuestoAlAlcance(usuario: { id: number; permisos: readonly Permiso[] }, creadoPor: number): boolean {
  return usuario.permisos.includes("presupuestos.todos") || creadoPor === usuario.id;
}
