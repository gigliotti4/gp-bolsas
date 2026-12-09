import Image from "next/image";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getUsuarioOpcional, inicioSegunRol } from "@/lib/auth";
import { LoginForm } from "./LoginForm";

/** Si ya hay una sesion valida (verificada en la base), no se muestra el login. */
async function RedirigirSiHaySesion() {
  const u = await getUsuarioOpcional();
  if (u) redirect(inicioSegunRol(u.rol));
  return null;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-tint p-4">
      <div className="w-full max-w-sm rounded-btn border border-line bg-surface p-8 shadow-sm">
        <Image
          src="/brand/logo-completo.webp"
          alt="GP Bolsas, calidad en bolsas de polietileno"
          width={220}
          height={92}
          priority
          className="mx-auto mb-6 h-auto w-56 rounded-btn bg-logo-plate p-2"
        />
        <h1 className="mb-6 text-center text-lg">Cotizador interno</h1>
        <Suspense fallback={null}>
          <RedirigirSiHaySesion />
        </Suspense>
        <LoginForm />
      </div>
    </main>
  );
}
