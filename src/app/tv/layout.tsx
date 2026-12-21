import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pantalla de producción | GP Bolsas",
  robots: { index: false, follow: false },
};

/**
 * Pantallas de TV de la planta: siempre en tema oscuro (refleja menos bajo las luces
 * de la nave) y con la letra proporcional al ancho de la tele, para que se lea igual
 * en una de 43" a 1920 px que en el navegador de un Chromecast, que dibuja a 960 px.
 * Todo lo de adentro mide en rem.
 */
export default function TvLayout({ children }: LayoutProps<"/tv">) {
  return (
    <div data-theme="dark" className="flex h-screen flex-col overflow-hidden bg-background text-foreground">
      <style>{"html{font-size:clamp(10px,1.2vw,44px)}"}</style>
      {children}
    </div>
  );
}
