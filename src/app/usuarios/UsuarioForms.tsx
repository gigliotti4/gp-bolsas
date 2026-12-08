"use client";

import { useActionState } from "react";
import { crearUsuario, restablecerPassword, type UsuarioState } from "./actions";
import { KeyRound } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";

function Mensaje({ state }: { state: UsuarioState }) {
  if (state?.error)
    return (
      <p role="alert" className="rounded-btn aviso-error px-3 py-2 text-sm">
        {state.error}
      </p>
    );
  if (state?.ok)
    return (
      <p role="status" className="rounded-btn bg-tint px-3 py-2 text-sm text-brand">
        {state.ok}
      </p>
    );
  return null;
}

export function NuevoUsuarioForm() {
  const [state, action, pending] = useActionState<UsuarioState, FormData>(crearUsuario, undefined);
  return (
    <form action={action} key={state?.ok} className="grid max-w-3xl grid-cols-1 gap-4 sm:grid-cols-2">
      <label className="etiqueta">
        Nombre
        <input name="nombre" required className="input" />
      </label>
      <label className="etiqueta">
        Email
        <input name="email" type="email" required autoComplete="off" className="input" />
      </label>
      <label className="etiqueta">
        Rol
        <select name="rol" defaultValue="vendedor" className="input">
          <option value="vendedor">Vendedor</option>
          <option value="admin">Administrador</option>
        </select>
      </label>
      <label className="etiqueta">
        Contraseña inicial (mín. 10 caracteres)
        <input name="password" type="password" required minLength={10} autoComplete="new-password" className="input" />
      </label>
      <div className="sm:col-span-2">
        <Mensaje state={state} />
      </div>
      <div className="sm:col-span-2">
        <button type="submit" disabled={pending} className="btn btn-primary disabled:opacity-60">
          {pending ? "Creando…" : "Crear usuario"}
        </button>
      </div>
    </form>
  );
}

export function RestablecerPasswordForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState<UsuarioState, FormData>(restablecerPassword, undefined);
  return (
    <form action={action} key={state?.ok} className="flex flex-col gap-1">
      <div className="flex gap-2">
        <input type="hidden" name="id" value={id} />
        <input
          name="password"
          type="password"
          required
          minLength={10}
          placeholder="Nueva contraseña"
          autoComplete="new-password"
          className="input py-1 text-sm"
        />
        <BotonIcono type="submit" disabled={pending} icono={KeyRound} titulo="Guardar la nueva contraseña" tono="brand" />
      </div>
      <Mensaje state={state} />
    </form>
  );
}
