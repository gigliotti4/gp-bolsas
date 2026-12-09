import { redirect } from "next/navigation";
import { Suspense } from "react";
import { logout } from "@/app/login/actions";
import { getUsuarioActual, inicioDe } from "@/lib/auth";

/** Usuario activo pero sin ningun permiso: el admin le tiene que asignar alguno en /usuarios. */
export default function SinAccesoPage() {
  return (
    <Suspense fallback={null}>
      <Contenido />
    </Suspense>
  );
}

async function Contenido() {
  const u = await getUsuarioActual();
  const inicio = inicioDe(u);
  if (inicio !== "/sin-acceso") redirect(inicio);
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-2xl">Sin acceso</h1>
      <p className="text-sm">
        Hola, <span className="font-semibold text-strong">{u.nombre}</span>. Tu usuario está activo pero todavía no tiene
        permisos asignados. Pedile al administrador que te los configure en Usuarios.
      </p>
      <form action={logout}>
        <button type="submit" className="btn btn-secondary">
          Cerrar sesión
        </button>
      </form>
    </main>
  );
}
