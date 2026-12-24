import type { MetadataRoute } from "next";
import { MANIFEST_SISTEMA } from "@/lib/pwa";

/** /manifest.webmanifest: el sistema se instala como app (src/lib/pwa.ts). */
export default function manifest(): MetadataRoute.Manifest {
  return MANIFEST_SISTEMA;
}
