import { TablasEnCards } from "@/components/TablasEnCards";
import type { Metadata, Viewport } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";
import { COLOR_MARCA } from "@/lib/pwa";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GP Bolsas | Cotizador",
  description: "Sistema interno de cotizaciones de GP Bolsas",
  applicationName: "GP Bolsas",
  // Se instala como app (src/lib/pwa.ts); en iPhone y iPad, "Agregar a inicio".
  appleWebApp: { capable: true, title: "GP Bolsas", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: COLOR_MARCA };

const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("tema");var d=t==="oscuro"||((!t||t==="sistema")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";if(localStorage.getItem("menu")==="chico")document.documentElement.dataset.menu="chico"}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${montserrat.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Fija el tema y el menu achicado antes de pintar para que no parpadee (SelectorTema, BotonAchicarMenu). */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <TablasEnCards />
      </body>
    </html>
  );
}
