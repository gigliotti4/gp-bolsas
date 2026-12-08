import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  serverExternalPackages: ["@electric-sql/pglite", "pg"],
  // Los PDFs leen el logo con fs: en Vercel hay que incluirlo en el bundle de las funciones.
  outputFileTracingIncludes: { "/*": ["public/brand/logo-completo.png"] },
  partialPrefetching: true,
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
