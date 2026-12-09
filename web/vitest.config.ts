import { defineConfig } from "vitest/config";

const here = new URL("./", import.meta.url).pathname;

export default defineConfig({
  test: { include: ["tests/**/*.test.ts"] },
  resolve: {
    alias: {
      "@/": here,
      // server-only throws outside a React Server Component; tests run in plain Node
      "server-only": here + "tests/stubs/server-only.ts",
    },
  },
});
