import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE_SESION, verificarSesion } from "@/lib/session-token";

/**
 * Redireccion rapida: sin una cookie de sesion valida solo se puede ver /login
 * y las rutas publicas de abajo (cotizador del sitio y pantallas de TV).
 * Es una primera barrera optimista. La verificacion real (usuario existente,
 * activo y con el rol correcto) se repite en cada pagina y accion.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const uid = await verificarSesion(request.cookies.get(COOKIE_SESION)?.value);

  // /login siempre es accesible: la pagina misma redirige si la sesion es valida en la base.
  // (Redirigir aca causaba un bucle con cookies de usuarios borrados o desactivados.)
  if (pathname === "/login") return NextResponse.next();
  // Cotizador del sitio web: publico, sin sesion (la ruta solo devuelve precios y guarda pedidos).
  if (pathname === "/api/cotizador-web") return NextResponse.next();
  // Asistente virtual del sitio: publico, sin sesion (cotiza y deja pedidos, como el cotizador).
  if (pathname === "/api/asistente-web") return NextResponse.next();
  // Pantallas de TV de la planta: entran con el codigo de la pantalla, sin sesion (solo muestran la cola de un sector).
  if (pathname === "/tv" || pathname.startsWith("/tv/")) return NextResponse.next();
  if (uid === null) {
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  // Todo menos assets de Next, la carpeta publica, los iconos y el manifest de la app
  // y su service worker (el navegador lo pide sin la cookie de sesion: sin esto, lo mandaria a /login).
  matcher: ["/((?!_next/static|_next/image|brand/|pwa/|icon.png|sw.js|manifest.webmanifest|.*\\.(?:png|jpg|jpeg|webp|svg|ico)$).*)"],
};
