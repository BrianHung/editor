import { chromium, type FullConfig } from "@playwright/test";

/**
 * Loads each page once before any test runs. On a cold start Vite optimizes the dependencies and
 * transforms every source file on the first request, which takes longer than a test's own timeout:
 * without this, the first test in each worker waits in `page.goto` for all of that and times out.
 * Once a page has drawn its first editor, the optimized dependencies and the transformed files are
 * cached, and every test's first load is as fast as its later ones.
 */
export default async function warmUp(config: FullConfig) {
  const baseURL = config.projects[0]?.use.baseURL;
  if (!baseURL) throw new Error("warm-up: the config has no baseURL to load.");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    for (const path of ["/", "/gallery/", "/examples/page-editor/"]) {
      await page.goto(new URL(path, baseURL).href, { timeout: 180_000 });
      await page.locator(".ProseMirror").first().waitFor({ timeout: 180_000 });
    }
  } finally {
    await browser.close();
  }
}
