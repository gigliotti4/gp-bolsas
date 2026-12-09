"use client";

import { useActionState, useState } from "react";
import { ETIQUETA_SECTOR, SECTORES, type Sector } from "@/lib/ot/opciones";
import type { Rol } from "@/lib/auth";
import { crearUsuario, editarUsuario, restablecerPassword, type UsuarioState } from "./actions";
import { KeyRound, Save } from "lucide-react";
import { BotonIcono } from "@/components/BotonIcono";

/** Vendedor para el selector: los inactivos solo se listan si ya estan vinculados. */
export type VendedorOpcion = { id: number; nombre: string; activo: boolean };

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

/** Rol + el dato que depende del rol: sector (operario) o vendedor vinculado (vendedor). */
function CamposRol({
  rol,
  onRol,
  sector,
  vendedorId,
  vendedores,
  compacto = false,
}: {
  rol: Rol;
  onRol: (r: Rol) => void;
  sector: Sector | null;
  vendedorId: number | null;
  vendedores: VendedorOpcion[];
  compacto?: boolean;
}) {
  // En la fila de la tabla el texto de la etiqueta va oculto (queda para lectores de pantalla).
  const input = compacto ? "input max-w-52 py-1 text-sm" : "input";
  const etiqueta = compacto ? "flex items-center" : "etiqueta";
  const texto = compacto ? "sr-only" : undefined;
  const opciones = vendedores.filter((v) => v.activo || v.id === vendedorId);
  return (
    <>
      <label className={etiqueta}>
        <span className={texto}>Rol</span>
        <select name="rol" value={rol} onChange={(e) => onRol(e.target.value as Rol)} aria-label="Rol" className={input}>
          <option value="vendedor">Vendedor</option>
          <option value="admin">Administrador</option>
          <option value="operario">Operario (tablet de sector)</option>
        </select>
      </label>
      {rol === "operario" && (
        <label className={etiqueta}>
          <span className={texto}>Sector</span>
          <select name="sector" defaultValue={sector ?? ""} required aria-label="Sector" className={input}>
            <option value="" disabled>
              Elegí el sector
            </option>
            {SECTORES.map((s) => (
              <option key={s} value={s}>
                {ETIQUETA_SECTOR[s]}
              </option>
            ))}
          </select>
        </label>
      )}
      {rol === "vendedor" && (
        <label className={etiqueta}>
          <span className={texto}>Vendedor vinculado (sus clientes)</span>
          <select name="vendedorId" defaultValue={vendedorId ?? ""} aria-label="Vendedor vinculado" className={input}>
            <option value="">Sin vincular</option>
            {opciones.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
                {!v.activo && " (inactivo)"}
              </option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}

export function NuevoUsuarioForm({ vendedores }: { vendedores: VendedorOpcion[] }) {
  const [state, action, pending] = useActionState<UsuarioState, FormData>(crearUsuario, undefined);
  const [rol, setRol] = useState<Rol>("vendedor");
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
      <CamposRol rol={rol} onRol={setRol} sector={null} vendedorId={null} vendedores={vendedores} />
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

/** Edicion en linea de nombre, email, rol y sector o vendedor, en la fila de la tabla. */
export function EditarUsuarioForm({
  usuario,
  vendedores,
}: {
  usuario: { id: number; nombre: string; email: string; rol: Rol; sector: Sector | null; vendedorId: number | null };
  vendedores: VendedorOpcion[];
}) {
  const [state, action, pending] = useActionState<UsuarioState, FormData>(editarUsuario, undefined);
  const [rol, setRol] = useState<Rol>(usuario.rol);
  return (
    <form action={action} className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={usuario.id} />
        <input name="nombre" defaultValue={usuario.nombre} required aria-label="Nombre" className="input max-w-56 py-1 text-sm font-semibold" />
        <input name="email" type="email" defaultValue={usuario.email} required aria-label="Email" className="input max-w-xs py-1 text-sm" />
        <CamposRol rol={rol} onRol={setRol} sector={usuario.sector} vendedorId={usuario.vendedorId} vendedores={vendedores} compacto />
        <BotonIcono type="submit" disabled={pending} icono={Save} titulo="Guardar los datos del usuario" tono="brand" />
      </div>
      <Mensaje state={state} />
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
