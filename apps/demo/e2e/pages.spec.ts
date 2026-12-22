import { readdirSync } from "node:fs";
import { expect, test } from "@playwright/test";

// Every page the demo serves loads with no error of any kind: the Gallery, the examples' index, and
// each example, from the folders /examples/ lists them by.
const examples = readdirSync(new URL("../src/pages/examples", import.meta.url), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `/examples/${entry.name}/`);

// Pages that fail for a cause outside the demo; each one names it. Remove a page once its cause lands.
const KNOWN_FAILURES: Record<string, string> = {};

for (const path of ["/", "/gallery/", "/examples/", ...examples]) {
  test(`${path} loads with no error`, async ({ page }) => {
    test.fail(path in KNOWN_FAILURES, KNOWN_FAILURES[path]);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(`console: ${message.text()}`);
    });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    if (await page.getByText("This page couldn't load").count()) errors.push("the error boundary's page");
    expect(errors).toEqual([]);
  });
}
