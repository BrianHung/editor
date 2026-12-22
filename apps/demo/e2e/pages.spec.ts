import { readdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

// Every page the demo serves loads with no error of any kind: the Gallery, the examples' index, and
// each example, from the folders /examples/ lists them by.
const examples = readdirSync(new URL("../src/pages/examples", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `/examples/${entry.name}/`);

// Pages that fail for a cause outside the demo; each one names it. Remove a page once its cause lands.
const COLOR = 'basicSetup() with color() throws, two values for the "color" mark: the RangeError fixed in core on v3-marijn-2';
const KNOWN_FAILURES: Record<string, string> = {
  "/examples/color-palette/": COLOR,
  "/examples/color-menu/": COLOR,
  "/examples/formatting-toolbar/": COLOR,
  // React (development only) warns "flushSync was called from inside a lifecycle method" twice as the page mounts.
  "/examples/message-composer/": "React's flushSync warning in development, from a dependency",
};

const paths = ["/", "/gallery/", "/examples/", ...examples];

/** What went wrong on `path`: page errors, console errors and the error boundary's page. */
async function errorsOf(page: Page, path: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  await page.goto(path);
  // A page that never settles is a failure of its own, not the whole crawl's timeout.
  await page.waitForLoadState("networkidle", { timeout: 60_000 }).catch(() => errors.push("never settled: still loading after 60s"));
  if (await page.getByText("This page couldn't load").count()) errors.push("the error boundary's page");
  return errors;
}

// One test, its pages loaded a few at a time in tabs of one browser: a page apiece costs a test's
// setup each, which is most of the time a page takes.
test("every page loads with no error", { tag: "@landing" }, async ({ context }) => {
  test.setTimeout(300_000);
  const found: Record<string, string[]> = {};
  const queue = [...paths];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      const page = await context.newPage();
      for (let path = queue.shift(); path; path = queue.shift()) {
        const errors = await errorsOf(page, path);
        if (errors.length) found[path] = errors;
        page.removeAllListeners("pageerror");
        page.removeAllListeners("console");
      }
      await page.close();
    }),
  );
  // A known failure that no longer fails is news too: its entry should go.
  const unexpected = Object.fromEntries(Object.entries(found).filter(([path]) => !(path in KNOWN_FAILURES)));
  const fixed = Object.keys(KNOWN_FAILURES).filter((path) => !(path in found));
  expect(unexpected).toEqual({});
  expect(fixed, "known failures that now load cleanly: remove them from KNOWN_FAILURES").toEqual([]);
});
