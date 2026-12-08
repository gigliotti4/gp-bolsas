import { jwtVerify, SignJWT } from "jose";

/**
 * Token de sesion firmado (JWT HS256). Sin dependencias de Next ni de la base,
 * para poder usarlo tanto en el proxy como en el servidor.
 * El token solo identifica al usuario; el rol y el estado "activo" se
 * consultan siempre en la base.
 */

export const COOKIE_SESION = "gp_session";
export const DURACION_SESION_S = 60 * 60 * 24 * 7;

function clave(): Uint8Array {
  const secreto = process.env.SESSION_SECRET;
  if (!secreto || secreto.length < 32) {
    throw new Error("SESSION_SECRET debe tener al menos 32 caracteres (ver .env.example).");
  }
  return new TextEncoder().encode(secreto);
}

export async function firmarSesion(userId: number): Promise<string> {
  return new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${DURACION_SESION_S}s`)
    .sign(clave());
}

/** Devuelve el id de usuario, o null si el token es invalido o vencio. */
export async function verificarSesion(token: string | undefined): Promise<number | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, clave(), { algorithms: ["HS256"] });
    return typeof payload.uid === "number" ? payload.uid : null;
  } catch {
    return null;
  }
}
