import { defineConfig, devices } from "@playwright/test";

// editor-components' own e2e tests, run against this site's static build (`pnpm build` first).
const port = Number(process.env.E2E_PORT ?? 5274);

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: `node scripts/serve.ts ${port}`, port, reuseExistingServer: process.env.E2E_REUSE === "1" },
});
