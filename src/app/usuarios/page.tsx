import { Suspense } from "react";
import { asc } from "drizzle-orm";
import { AppShell } from "@/components/AppShell";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { requerirAdmin } from "@/lib/auth";
import { cambiarEstadoUsuario } from "./actions";
import { NuevoUsuarioForm, RestablecerPasswordForm } from "./UsuarioForms";
import { Ban, RotateCcw } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";

export default function UsuariosPage() {
  return (
    <AppShell active="/usuarios" title="Usuarios" action={<span />}>
      <Suspense fallback={<p className="text-sm">Cargando usuarios…</p>}>
        <Contenido />
      </Suspense>
    </AppShell>
  );
}

async function Contenido() {
  const yo = await requerirAdmin();
  const filas = await db.select().from(usuarios).orderBy(asc(usuarios.nombre));

  return (
    <div className="flex flex-col gap-10">
      <section>
        <h2 className="mb-3 text-lg">Equipo</h2>
        <div className="overflow-x-auto rounded-btn border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-tint text-xs uppercase tracking-wide">
              <tr>
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Nueva contraseña</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filas.map((u) => (
                <tr key={u.id} className="border-t border-line align-top">
                  <td className="px-4 py-3 font-semibold text-strong">{u.nombre}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3">{u.rol === "admin" ? "Administrador" : "Vendedor"}</td>
                  <td className="px-4 py-3">{u.activo ? "Activo" : "Inactivo"}</td>
                  <td className="px-4 py-3">
                    <RestablecerPasswordForm id={u.id} />
                  </td>
                  <td className="px-4 py-3">
                    {u.id !== yo.id && (
                      <form action={cambiarEstadoUsuario}>
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="activo" value={String(!u.activo)} />
                        <BotonIcono
                          type="submit"
                          icono={u.activo ? Ban : RotateCcw}
                          titulo={u.activo ? "Desactivar usuario" : "Reactivar usuario"}
                          tono={u.activo ? "peligro" : "brand"}
                        />
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-lg">Agregar usuario</h2>
        <NuevoUsuarioForm />
      </section>
    </div>
  );
}
