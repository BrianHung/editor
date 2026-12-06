import { defineConfig, devices } from "@playwright/test";

// editor-components' own e2e tests, run against this site's static build (`pnpm build` first).
const port = Number(process.env.E2E_PORT ?? 5274);

export default defineConfig({
  testDir: "e2e",
  // Menus and toolbars fade in where a style says; geometry is measured at rest, so motion is
  // reduced unless a test of the motion asks for it (`reducedMotion: "no-preference"`).
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure", reducedMotion: "reduce" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: `node scripts/serve.ts ${port}`, port, reuseExistingServer: process.env.E2E_REUSE === "1" },
});
