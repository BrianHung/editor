import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

// The site's own tests: every page builds, renders its heading and its demos, and has its Markdown.
// How the components behave is editor-components' to test, on its own example pages.

const meta: string[] = JSON.parse(readFileSync(new URL("../content/meta.json", import.meta.url), "utf8")).pages;
const pages = meta.filter((item) => !item.startsWith("---") && !item.startsWith("["));

for (const path of pages) {
  test(`/${path}/ renders its heading and demos, and /${path}.md is its Markdown`, async ({ page, request }) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`/${path}/`);
    const title = (await page.locator("h1").first().textContent())!.trim();
    expect(title.length).toBeGreaterThan(0);
    // Each demo is an editor-components example from the submodule; it mounts once hydrated.
    for (const preview of await page.locator("[data-slot=preview]").all()) await expect(preview.locator("[contenteditable]").first()).toBeVisible();
    expect(errors).toEqual([]);

    const md = await request.get(`/${path}.md`);
    expect(md.ok()).toBe(true);
    expect(await md.text()).toContain(`# ${title}`);
  });
}

test("a demo's View Code is the example's file from editor-components", async ({ page }) => {
  await page.goto("/docs/table/");
  await expect(page.locator("[data-slot=preview] [contenteditable]").first()).toBeVisible();
  await expect(page.getByText("export function TableDemo()").first()).toBeAttached();
});

test("the home page shows each look from editor-components", async ({ page }) => {
  await page.goto("/");
  for (const look of ["Linear", "Notion"]) {
    await page.getByRole("tab", { name: look }).click();
    await expect(page.getByRole("region", { name: look }).first()).toBeVisible();
  }
});

test("the gallery opens on the look in the URL", async ({ page }) => {
  await page.goto("/gallery/#slack");
  await expect(page.getByRole("tab", { name: "Slack" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("region", { name: "Slack" }).first()).toBeVisible();
});

test("llms.txt lists the pages as Markdown", async ({ request }) => {
  const text = await (await request.get("/llms.txt")).text();
  for (const path of pages) expect(text).toContain(`/${path}.md`);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test("a docs page with long code is no wider than the screen", async ({ page }) => {
    await page.goto("/docs/video/");
    await expect(page.locator("[data-slot=preview] [contenteditable]").first()).toBeVisible();
    expect(await page.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth])).toEqual([375, 375, 375]);
  });
});
