import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // pool vmThreads: con forks/threads Vitest 5.1.2 falla en Windows ("reading 'config'").
  test: { include: ["src/**/*.test.ts"], pool: "vmThreads" },
});

