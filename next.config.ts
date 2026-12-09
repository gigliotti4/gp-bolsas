import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Los PDFs leen el logo con fs: en Vercel hay que incluirlo en el bundle de las funciones.
  outputFileTracingIncludes: { "/*": ["public/brand/logo-completo.png"] },
  partialPrefetching: true,
  // En dev, Next bloquea los recursos de HMR para hosts distintos de localhost y la pagina
  // no hidrata (los botones con useState no responden). Permite probar la tablet por IP.
  allowedDevOrigins: ["127.0.0.1"],
  // La foto de la bolsa se sube por server action: el tope por defecto es 1 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
