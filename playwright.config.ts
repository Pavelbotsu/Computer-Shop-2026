// Browser test of the cart (Lab 10 extension): `npm run test:e2e` after `npm run build`.
// Runs the production build on port 3100 against the local throwaway database computer_shop_e2e_test.
import { defineConfig, devices } from "@playwright/test";
import { TEST_AUTH_ENV } from "./tests/integration/test-auth";
import { BASE_URL, E2E_PORT, e2eDatabaseUrl } from "./tests/e2e/support";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "**/*.spec.ts",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 30_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    trace: "retain-on-failure",
    // Locally an installed Edge/Chrome can be used instead of downloading Chromium:
    // PLAYWRIGHT_CHANNEL=msedge npm run test:e2e
    ...devices["Desktop Chrome"],
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  webServer: {
    command: `npm run start -- --port ${E2E_PORT}`,
    // Playwright starts the server BEFORE globalSetup creates the database - wait for a static page.
    url: `${BASE_URL}/about`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl(),
      DATABASE_POOL_MAX: "5",
      BETTER_AUTH_SECRET: TEST_AUTH_ENV.secret,
      BETTER_AUTH_URL: BASE_URL,
      GITHUB_CLIENT_ID: TEST_AUTH_ENV.github.clientId,
      GITHUB_CLIENT_SECRET: TEST_AUTH_ENV.github.clientSecret,
    },
  },
});
