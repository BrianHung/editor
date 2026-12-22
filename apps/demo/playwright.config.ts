import { defineConfig, devices } from "@playwright/test";

// Another checkout's dev server may hold the default port; a worktree sets E2E_PORT to test its own.
const port = Number(process.env.E2E_PORT ?? 5180);

export default defineConfig({
  testDir: "e2e",
  // Loads each page once before the tests, so a cold start's dependency optimizing isn't paid inside
  // the first test of every worker.
  globalSetup: "./e2e/warm-up.ts",
  // A trace of any failure, to open with `npx playwright show-trace`.
  // Menus and toolbars fade in where a style says; geometry is measured at rest, so motion is
  // reduced unless a test of the motion asks for it (`reducedMotion: "no-preference"`).
  use: { baseURL: `http://localhost:${port}`, trace: "retain-on-failure", reducedMotion: "reduce" },
  // Two tiers (docs/testing.md). `npm run test:e2e`, the landing gate, is the tests tagged `@landing`
  // in Chromium: a journey apiece. `npm run test:e2e:release` is every project here. WebKit runs the
  // specs whose input differs in Safari (a composition there starts before its keydown, and its
  // committing Enter comes after it ends), and the everyday editing ones: typing, marks, links and
  // find; Firefox runs typing, marks and links.
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      testMatch: ["block-selection.spec.ts", "editing.spec.ts", "find.spec.ts", "ime.spec.ts", "inline.spec.ts", "link.spec.ts"],
    },
    // Not find.spec.ts yet: in Firefox, F6 doesn't move focus to the find bar, and the bar's placement test fails.
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, testMatch: ["editing.spec.ts", "inline.spec.ts", "link.spec.ts"] },
  ],
  // A server already on the port is only reused when asked (E2E_REUSE=1, for a dev server you
  // started); otherwise a port another app holds fails at once instead of testing that app.
  webServer: { command: `npx vite --port ${port} --strictPort`, port, reuseExistingServer: process.env.E2E_REUSE === "1" },
});
