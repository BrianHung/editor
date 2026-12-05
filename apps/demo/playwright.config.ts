import { defineConfig, devices } from "@playwright/test";

// Another checkout's dev server may hold the default port; a worktree sets E2E_PORT to test its own.
const port = Number(process.env.E2E_PORT ?? 5180);

export default defineConfig({
  testDir: "e2e",
  // A trace of any failure, to open with `npx playwright show-trace`.
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: `npx vite --port ${port} --strictPort`, port, reuseExistingServer: true },
});
