import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Integration tests: need Docker (`docker compose up -d --wait`) and TEST_DATABASE_URL in .env.
// Files run one after another because they share one test database.
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    globalSetup: ["tests/integration/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
