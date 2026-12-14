import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const toPath = (r: string) => fileURLToPath(new URL(r, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": toPath("./src"),
      "server-only": toPath("./tests/vacio.ts"),
    },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    globalSetup: "./tests/preparar-bd.ts",
    // Comparten la base de datos.
    fileParallelism: false,
  },
});
