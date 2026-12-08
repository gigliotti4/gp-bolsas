"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(login, undefined);

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-semibold text-strong">
        Email
        <input
          name="email"
          defaultValue={state?.email}
          type="email"
          autoComplete="username"
          required
          className="rounded-btn border border-line px-3 py-2 font-normal text-foreground"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm font-semibold text-strong">
        Contraseña
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="rounded-btn border border-line px-3 py-2 font-normal text-foreground"
        />
      </label>
      {state?.error && (
        <p role="alert" className="rounded-btn bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
        {pending ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
