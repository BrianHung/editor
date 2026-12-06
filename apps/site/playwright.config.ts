import { defineConfig, devices } from "@playwright/test";

// The site's tests (e2e/site.spec.ts), run against its static build (`pnpm build` first). How the
// components behave is tested in editor-components, on its own example pages.
const port = Number(process.env.E2E_PORT ?? 5274);

export default defineConfig({
  testDir: "e2e",
  // Menus and toolbars fade in where a style says; geometry is measured at rest, so motion is
  // reduced unless a test of the motion asks for it (`reducedMotion: "no-preference"`).
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure", reducedMotion: "reduce" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: `pnpm exec docs-ui-serve ${port}`, port, reuseExistingServer: process.env.E2E_REUSE === "1" },
});
