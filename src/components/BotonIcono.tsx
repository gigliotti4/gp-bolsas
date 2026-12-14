import Link from "next/link";
import type { LucideIcon } from "lucide-react";

type Tono = "normal" | "brand" | "peligro";

type Comun = {
  icono: LucideIcon;
  /** Texto del tooltip y del lector de pantalla. Obligatorio: el boton no tiene texto visible. */
  titulo: string;
  tono?: Tono;
  className?: string;
};

type ComoEnlace = Comun & { href: string; target?: string; rel?: string };
type ComoBoton = Comun & {
  href?: undefined;
  type?: "button" | "submit";
  onClick?: () => void;
  disabled?: boolean;
};

const TONOS: Record<Tono, string> = {
  normal: "text-foreground/70 hover:text-strong",
  brand: "text-brand hover:text-brand-hover",
  peligro: "text-foreground/70 hover:text-danger",
};

/**
 * Accion compacta de una fila o un item: solo icono, con tooltip nativo
 * (`title`) y `aria-label`. Si recibe `href` es un enlace; si no, un boton.
 */
export function BotonIcono(props: ComoEnlace | ComoBoton) {
  const { icono: Icono, titulo, tono = "normal", className = "" } = props;
  const clase = `inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-btn transition-colors hover:bg-tint disabled:opacity-50 disabled:hover:bg-transparent ${TONOS[tono]} ${className}`;
  const contenido = <Icono size={18} aria-hidden="true" />;
  if (props.href !== undefined) {
    const { href, target, rel } = props;
    // En pestaña nueva va un <a> comun: Link prefetchea el destino, y si es un
    // route handler (un PDF) lo generaria por cada fila visible.
    if (target === "_blank") {
      return (
        <a href={href} target={target} rel={rel ?? "noopener"} title={titulo} aria-label={titulo} className={clase}>
          {contenido}
        </a>
      );
    }
    return (
      <Link href={href} target={target} rel={rel} title={titulo} aria-label={titulo} className={clase}>
        {contenido}
      </Link>
    );
  }
  const { type = "button", onClick, disabled } = props;
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={titulo} aria-label={titulo} className={clase}>
      {contenido}
    </button>
  );
}
