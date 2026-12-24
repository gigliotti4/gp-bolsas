import type { MetadataRoute } from "next";

/**
 * El sistema se instala como app (PWA) en tablets, celulares y TV box: se abre
 * desde un icono, sin la barra del navegador. Hay dos apps:
 * - la del sistema, que abre en "/" (cada usuario cae en su inicio: los operarios en la tablet);
 * - la de las teles, a pantalla completa, que abre la ultima pantalla usada en ese aparato.
 * Puro: lo usan app/manifest.ts y la ruta del manifest de las teles.
 */

const ICONOS: MetadataRoute.Manifest["icons"] = [
  { src: "/pwa/icono-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
  { src: "/pwa/icono-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
  { src: "/pwa/icono-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
];

/** Verde de la marca (--brand-primary de globals.css). */
export const COLOR_MARCA = "#077a0a";
/** Fondo de las teles (--background del tema oscuro: siempre van en oscuro). */
export const COLOR_TV = "#111513";

export const MANIFEST_SISTEMA: MetadataRoute.Manifest = {
  id: "/",
  name: "GP Bolsas",
  short_name: "GP Bolsas",
  description: "Sistema interno de GP Bolsas: presupuestos, órdenes de trabajo y producción.",
  lang: "es-AR",
  start_url: "/",
  scope: "/",
  display: "standalone",
  background_color: "#ffffff",
  theme_color: COLOR_MARCA,
  icons: ICONOS,
};

/** Cookie donde la tele recuerda su pantalla, para que la app abra directo en ella. */
export const COOKIE_ULTIMA_PANTALLA = "gp_tv_pantalla";
/** `/tv?abrir=ultima`: lo pide la app de las teles al abrirse. */
export const ABRIR_ULTIMA = "ultima";

export const MANIFEST_TV: MetadataRoute.Manifest = {
  id: "/tv",
  name: "GP Bolsas · Pantalla de producción",
  short_name: "GP Bolsas TV",
  description: "Pantalla de un sector de la planta: qué hace cada máquina y qué sigue.",
  lang: "es-AR",
  start_url: `/tv?abrir=${ABRIR_ULTIMA}`,
  scope: "/tv",
  display: "fullscreen",
  orientation: "landscape",
  background_color: COLOR_TV,
  theme_color: COLOR_TV,
  icons: ICONOS,
};
