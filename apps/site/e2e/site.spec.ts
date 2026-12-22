import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

// The site's own tests: every page builds, renders its heading and its demos, and has its Markdown.
// How the components behave is editor-components' to test, on its own example pages.

const meta: string[] = JSON.parse(readFileSync(new URL("../content/meta.json", import.meta.url), "utf8")).pages;
const pages = meta.filter((item) => !item.startsWith("---") && !item.startsWith("["));

// Pages whose demo throws for a cause outside the site; each one names it. Remove a page once its cause lands.
const COLOR = 'basicSetup() with color() throws, two values for the "color" mark: the RangeError fixed in core on v3-marijn-2';
const KNOWN_FAILURES: Record<string, string> = {
  "docs/color-palette": COLOR,
  "docs/color-menu": COLOR,
  "docs/formatting-toolbar": COLOR,
};

/** What went wrong while `page` loaded: uncaught errors, console errors, and the error boundary's page. */
function watchErrors(page: Page): () => Promise<string[]> {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return async () => {
    if (await page.getByText("This page couldn't load").count()) errors.push("the error boundary's page");
    return errors;
  };
}

// Every page in the content tree, the home page and the Gallery load with no error, of any kind.
for (const path of ["", ...pages, "gallery"]) {
  test(`/${path}${path ? "/" : ""} loads with no error`, async ({ page }) => {
    test.fail(path in KNOWN_FAILURES, KNOWN_FAILURES[path]);
    const errors = watchErrors(page);
    await page.goto(path ? `/${path}/` : "/");
    await page.waitForLoadState("networkidle");
    expect(await errors()).toEqual([]);
  });
}

for (const path of pages) {
  test(`/${path}/ renders, and /${path}.md is Markdown`, async ({ page, request }) => {
    test.fail(path in KNOWN_FAILURES, KNOWN_FAILURES[path]);
    await page.goto(`/${path}/`);
    const title = (await page.locator("h1").first().textContent())!.trim();
    expect(title.length).toBeGreaterThan(0);
    // Each demo is an editor-components example from apps/demo; it mounts once hydrated.
    for (const preview of await page.locator("[data-slot=preview]").all()) await expect(preview.locator("[contenteditable]").first()).toBeVisible();

    const md = await request.get(`/${path}.md`);
    expect(md.ok()).toBe(true);
    expect(await md.text()).toContain(`# ${title}`);
  });
}

test("View Code shows the example's file", async ({ page }) => {
  await page.goto("/docs/table/");
  await expect(page.locator("[data-slot=preview] [contenteditable]").first()).toBeVisible();
  await expect(page.getByText("export function TableDemo()").first()).toBeAttached();
});

test("the home page shows each look", async ({ page }) => {
  // the home page shows each look from editor-components, the chat apps mid-conversation
  await page.goto("/");
  for (const look of ["Notion", "Linear", "Slack", "Claude", "ChatGPT"]) {
    await page.getByRole("tab", { name: look, exact: true }).click();
    await expect(page.getByRole("region", { name: look })).toBeVisible();
  }
  // A conversation, not the new chat (the gallery's): a message in the thread and the reply box under it.
  await page.getByRole("tab", { name: "Claude", exact: true }).click();
  const claude = page.getByRole("region", { name: "Claude" });
  await expect(claude.getByLabel("Reply")).toBeVisible();
  await expect(claude.getByText("What can I help you with?")).toHaveCount(0);
  await page.getByRole("tab", { name: "ChatGPT", exact: true }).click();
  const chatgpt = page.getByRole("region", { name: "ChatGPT" });
  await expect(chatgpt.getByText("How do I rename a git branch?")).toBeVisible();
  await expect(chatgpt.getByText("What should we work on?")).toHaveCount(0);
  await expect(page.getByRole("tab", { name: "New chat" })).toHaveCount(0);
});

test("no footer; the sidebar reaches the window's bottom", async ({ page }) => {
  // there is no footer, and the sidebar reaches the window's bottom at the end of a long page
  await page.setViewportSize({ width: 1440, height: 1211 });
  await page.goto("/docs/table/");
  await expect(page.locator("footer")).toHaveCount(0);
  await expect(page.getByText("MIT License")).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const sidebar = page.locator("aside").filter({ has: page.getByRole("navigation", { name: "Docs" }) });
  await expect.poll(async () => (await sidebar.boundingBox())!.y + (await sidebar.boundingBox())!.height).toBeCloseTo(1211, 0);
  // Its last page is reachable.
  await sidebar.evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await expect(sidebar.getByRole("link").last()).toBeInViewport();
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
