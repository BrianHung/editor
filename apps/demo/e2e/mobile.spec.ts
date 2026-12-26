import { expect, test } from "./test";

// A phone: 375 CSS pixels wide, where a page wider than the screen zooms out to fit.
test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

test("phone: no gallery style is wider than the screen", async ({ page }) => {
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

test("phone: the issue truncates its title on one line", async ({ page }) => {
  await page.goto("/gallery/#linear");
  const scene = page.getByRole("region", { name: "Linear" });
  const id = scene.getByText("ENG-482", { exact: true });
  const title = scene.getByText("Menus open at the caret", { exact: true }).first();
  const [idBox, titleBox] = [await id.boundingBox(), await title.boundingBox()];
  expect(idBox?.height).toBeLessThan(20);
  expect(titleBox?.height).toBeLessThan(20);
  expect(Math.abs((idBox?.y ?? 0) - (titleBox?.y ?? 0))).toBeLessThan(2);
});

test("phone: a tap shows a block's handle, whose menu edits it", async ({ page }) => {
  // a finger hovers nothing: a tap on a block shows its handle above its line, with a finger's targets, and its menu duplicates and deletes the block
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const line = text.getByText("Ship the gallery");
  await line.tap();
  const options = page.getByRole("button", { name: "Block options" });
  await expect(options).toBeVisible();
  const box = (await options.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  // Above the line, so it covers none of its words.
  const words = (await line.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(words.y + 1);
  // A finger's target, 44 px, up from the line and out from the pair, though it draws smaller; the line's words stay the line's.
  const hit = (x: number, y: number) => options.evaluate((el, [x, y]) => el.contains(document.elementFromPoint(x!, y!)), [x, y]);
  expect(await hit(box.x + box.width + 22, box.y + box.height / 2)).toBe(true);
  expect(await hit(box.x + box.width / 2, box.y + box.height - 43)).toBe(true);
  expect(await hit(box.x + box.width / 2, words.y + 2)).toBe(false);
  await options.tap();
  await page.getByRole("menuitem", { name: /^Duplicate/ }).tap();
  await expect(text.getByText("Ship the gallery")).toHaveCount(2);
  await text.getByText("Ship the gallery").first().tap();
  await options.tap();
  await page.getByRole("menuitem", { name: /^Delete/ }).tap();
  await expect(text.getByText("Ship the gallery")).toHaveCount(1);
});

test("phone: the toolbar's Turn into opens on the screen", async ({ page }) => {
  // A menu that opens beside its button has no room either side on a phone: it drops below or above, whole on the screen
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.getByText("Ship the gallery").tap();
  await page.keyboard.press("End");
  for (let i = 0; i < 7; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page
    .locator("[data-slot=bubble-menu]")
    .getByRole("button", { name: /^Turn into/ })
    .tap();
  const menu = page.getByRole("menu", { name: "Turn into" });
  await expect(menu).toBeVisible();
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
});

test("phone: the docked toolbar scrolls the selection clear", async ({ page }) => {
  // a word selected where the docked toolbar comes up is scrolled above it, and stays there as the toolbar shows
  await page.goto("/examples/page-editor/");
  const text = page.getByLabel("Page text", { exact: true });
  await text.locator(":scope > p").first().tap();
  // Lines enough to scroll, then the last one at the very foot of the screen.
  await page.keyboard.press("ControlOrMeta+End");
  for (let i = 0; i < 30; i++) await page.keyboard.press("Enter");
  await page.keyboard.type("Select this word at the foot");
  const line = text.getByText("Select this word at the foot");
  await line.evaluate((p) => window.scrollBy(0, p.getBoundingClientRect().bottom - window.innerHeight + 4));
  // "this", as a long press selects a word: by touch, which never scrolls the text.
  await line.tap();
  await line.evaluate((p) => {
    const node = document.createTreeWalker(p, NodeFilter.SHOW_TEXT).nextNode()!;
    document.getSelection()!.setBaseAndExtent(node, 7, node, 11);
  });
  const bar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
  await expect(bar).toBeVisible();
  await expect
    .poll(async () => {
      const top = (await bar.boundingBox())!.y;
      const word = await page.evaluate(() => document.getSelection()!.getRangeAt(0).getBoundingClientRect().bottom);
      return word <= top;
    })
    .toBe(true);
});
