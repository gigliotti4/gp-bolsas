import "server-only";
import { crearDb, type Db } from "./client";
import * as schema from "./schema";

const globalParaDb = globalThis as unknown as { __db?: Db };

function conexion(): Db {
  // En desarrollo Next recarga los modulos: se guarda la conexion para no abrir
  // varias instancias sobre la misma carpeta de PGlite.
  return (globalParaDb.__db ??= crearDb());
}

/**
 * Conexion perezosa: no se abre al importar el modulo, solo en la primera
 * consulta. Asi `next build` (varios workers que importan el codigo) no abre
 * PGlite varias veces sobre la misma carpeta.
 */
export const db: Db = new Proxy({} as Db, {
  get(_destino, propiedad) {
    const real = conexion();
    const valor = Reflect.get(real, propiedad, real);
    return typeof valor === "function" ? valor.bind(real) : valor;
  },
});

export { schema };
