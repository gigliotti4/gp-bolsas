import { MonitorPlay } from "lucide-react";

/**
 * Entrada de la tele: se escribe el codigo de la pantalla con el control remoto.
 * Formulario GET comun (sin JavaScript), que lleva a /tv?codigo=...
 */
export function FormCodigo({ titulo, error, valor }: { titulo: string; error?: string; valor?: string }) {
  return (
    <main className="m-auto flex w-full max-w-[44rem] flex-col gap-[1.2rem] p-[2rem]">
      <h1 className="flex items-center gap-[0.8rem] text-[2.2rem] font-bold text-strong">
        <MonitorPlay className="h-[2.4rem] w-[2.4rem] text-brand" aria-hidden="true" /> {titulo}
      </h1>
      <p className="text-[1.3rem]">
        Escribí el código de la pantalla. Lo da el encargado desde Máquinas y personal, en el sistema.
      </p>
      <form action="/tv" method="get" className="flex flex-col gap-[1rem]">
        <label className="flex flex-col gap-[0.4rem] text-[1.2rem]">
          Código
          <input
            name="codigo"
            defaultValue={valor}
            required
            autoFocus
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            placeholder="ABCDE-FGHJK"
            className="rounded-btn border-2 border-line bg-surface px-[1rem] py-[0.6rem] text-[2rem] font-bold uppercase tracking-[0.15em] text-strong outline-none focus:border-brand"
          />
        </label>
        {error && (
          <p role="alert" className="aviso-error rounded-btn px-[1rem] py-[0.6rem] text-[1.2rem]">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary justify-center py-[0.7rem] text-[1.5rem]">
          Entrar
        </button>
      </form>
    </main>
  );
}
