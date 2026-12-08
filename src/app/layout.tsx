import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "GP Bolsas | Cotizador",
  description: "Sistema interno de cotizaciones de GP Bolsas",
};

const SCRIPT_TEMA = `(function(){try{var t=localStorage.getItem("tema");var d=t==="oscuro"||((!t||t==="sistema")&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light"}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es-AR" className={`${montserrat.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        {/* Fija el tema antes de pintar para que no parpadee. Misma logica que SelectorTema. */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
