import { expect, test } from "@playwright/test";

// A phone: 375 CSS pixels wide, where a page wider than the screen zooms out to fit.
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

test("Phone: no gallery style, nor an example, is wider than the screen", async ({ page }) => {
  const width = () => page.evaluate(() => [document.documentElement.scrollWidth, document.body.scrollWidth, innerWidth]);
  await page.goto("/gallery/");
  for (const style of ["Notion", "Linear", "Slack", "Claude", "ChatGPT"]) {
    await page.getByRole("tab", { name: style, exact: true }).tap();
    await expect(page.getByRole("region", { name: style }).first()).toBeVisible();
    expect(await width(), style).toEqual([375, 375, 375]);
  }
  await page.goto("/examples/video/");
  expect(await width(), "video example").toEqual([375, 375, 375]);
});

test("Phone: the Linear issue keeps its identifier on one line and truncates the title", async ({ page }) => {
  await page.goto("/gallery/#linear");
  const scene = page.getByRole("region", { name: "Linear" });
  const id = scene.getByText("ENG-482", { exact: true });
  const title = scene.getByText("Menus open at the caret", { exact: true }).first();
  const [idBox, titleBox] = [await id.boundingBox(), await title.boundingBox()];
  expect(idBox?.height).toBeLessThan(20);
  expect(titleBox?.height).toBeLessThan(20);
  expect(Math.abs((idBox?.y ?? 0) - (titleBox?.y ?? 0))).toBeLessThan(2);
});

test("Phone: a tap in the page shows no block handle, as a finger hovers nothing", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.getByText("Ship the gallery").tap();
  // The handle follows the pointer a frame later.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await expect(page.getByRole("button", { name: "Block options" })).toHaveCount(0);
});
