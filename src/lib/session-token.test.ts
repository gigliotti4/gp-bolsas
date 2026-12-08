import { beforeAll, describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { firmarSesion, verificarSesion } from "./session-token";

beforeAll(() => {
  process.env.SESSION_SECRET = "x".repeat(40);
});

describe("token de sesion", () => {
  it("firma y verifica", async () => {
    const t = await firmarSesion(7);
    expect(await verificarSesion(t)).toBe(7);
  });

  it("rechaza vacio, basura y tokens manipulados", async () => {
    expect(await verificarSesion(undefined)).toBeNull();
    expect(await verificarSesion("abc")).toBeNull();
    const t = await firmarSesion(7);
    const roto = t.slice(0, -2) + (t.endsWith("AA") ? "BB" : "AA");
    expect(await verificarSesion(roto)).toBeNull();
  });

  it("rechaza un token firmado con otro secreto", async () => {
    const ajeno = await new SignJWT({ uid: 1 })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("y".repeat(40)));
    expect(await verificarSesion(ajeno)).toBeNull();
  });

  it("rechaza un token vencido", async () => {
    const vencido = await new SignJWT({ uid: 1 })
      .setProtectedHeader({ alg: "HS256" })
      .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
      .sign(new TextEncoder().encode("x".repeat(40)));
    expect(await verificarSesion(vencido)).toBeNull();
  });
});
