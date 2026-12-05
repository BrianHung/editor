import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  // A trace of any failure, to open with `npx playwright show-trace`.
  use: { baseURL: "http://localhost:5180", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: { command: "npx vite --port 5180 --strictPort", port: 5180, reuseExistingServer: true },
});
