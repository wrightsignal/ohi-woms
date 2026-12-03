import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    // Servers (Vercel) run in UTC; test that Cincinnati-time logic holds there.
    env: { TZ: "UTC" },
    environment: "node",
  },
});
