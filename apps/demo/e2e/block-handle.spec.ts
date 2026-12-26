import { expect, test } from "./test";
import { positioned } from "./position";

test("the handle follows the hovered block; its menu duplicates", async ({ page }) => {
  // the handle follows the hovered block and centres on its first line; its menu duplicates the block
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const options = page.getByRole("button", { name: "Block options" });
  const blocks = text.locator(":scope > :not([data-node=title])");

  // The paragraph, "This week", the to-dos and "Launch". Near the bottom of the first to-do is the
  // item nested in it, so the pointer stays on its first line.
  for (const i of [0, 1, 2, 3, 4]) {
    const block = blocks.nth(i);
    await block.scrollIntoViewIfNeeded();
    const box = (await block.boundingBox())!;
    await page.mouse.move(box.x + 40, i === 2 ? box.y + 8 : box.y + box.height - 4);
    // A list item's first line is its first text block's.
    const line = await block.evaluate((el) => {
      const first = el.matches("p, h1, h2, h3") ? el : (el.querySelector("p, h1, h2, h3") ?? el);
      const style = getComputedStyle(first);
      return first.getBoundingClientRect().top + Number.parseFloat(style.paddingTop) + Number.parseFloat(style.lineHeight) / 2;
    });
    await expect
      .poll(async () => {
        const handle = await options.boundingBox();
        return handle && Math.round(handle.y + handle.height / 2 - line);
      })
      .toBe(0);
  }

  // The heading, duplicated from its menu, keeps the text focused.
  const headings = text.locator(":scope > h3");
  const count = await headings.count();
  await headings.first().hover();
  await options.click();
  await page.getByRole("menuitem", { name: /duplicate/i }).click();
  await expect(headings).toHaveCount(count + 1);
  await expect(text).toBeFocused();
});

test("a block dropped at either end goes first or last", { tag: "@landing" }, async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto("/");
  const editor = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = editor.locator(":scope > :not([data-node=title])");
  const handle = page.getByRole("button", { name: "Block options" });
  const texts = () => blocks.evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  const drag = async (index: number, to: (first: DOMRect, last: DOMRect) => number) => {
    const box = (await blocks.nth(index).boundingBox())!;
    await page.mouse.move(box.x + 30, box.y + 8);
    await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
    const from = await positioned(handle);
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    const [first, last] = await blocks.evaluateAll((els) => [els[0]!.getBoundingClientRect(), els.at(-1)!.getBoundingClientRect()]);
    await page.mouse.move(first.x + 60, to(first, last), { steps: 10 });
    await page.mouse.up();
  };

  const third = (await texts())[2]!;
  await drag(2, (first) => first.y - 20);
  await expect.poll(async () => (await texts())[0]).toBe(third);

  const moved = (await texts())[1]!;
  // The page can be taller than the scene: scrolled to its end, the room below its last block shows.
  await editor.evaluate((el) => {
    const scroller = el.closest(".overflow-y-auto")!;
    scroller.scrollTop = scroller.scrollHeight;
  });
  await drag(1, (_, last) => last.y + last.height + 30);
  // Last, after the page's empty last line: the room below the last block is the page's own.
  await expect.poll(async () => (await texts()).at(-1)).toBe(moved);
});

test("a dragged block shows its drop line until the drop", async ({ page }) => {
  // a block dragged by its handle shows a line between blocks where it will land, gone on the drop
  // Tall enough that the drop is far from the window's edge, where the page would scroll under the drag.
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/");
  const editor = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = editor.locator(":scope > :not([data-node=title])");
  const handle = page.getByRole("button", { name: "Block options" });
  const line = page.locator('[data-slot="editor-drop-indicator"]');
  const moved = (await blocks.nth(0).textContent())!;

  const box = (await blocks.nth(0).boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 8);
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // Into the lower half of the fourth block, a to-do, near its start: the line is along its bottom
  // edge, as wide as the block. Further in, over its text, the line would be inside it, after its
  // text, as wide as that.
  const target = (await blocks.nth(3).boundingBox())!;
  await page.mouse.move(target.x + 8, target.y + target.height - 2, { steps: 10 });
  // The browser sends dragover again while the pointer rests; a last small move stands in for it.
  await page.mouse.move(target.x + 9, target.y + target.height - 2);
  await expect(line).toHaveCount(1);
  const drawn = (await line.boundingBox())!;
  expect(Math.abs(drawn.y + drawn.height / 2 - (target.y + target.height))).toBeLessThan(4);
  expect(Math.abs(drawn.width - target.width)).toBeLessThan(2);
  await expect(page.locator(".editor-drop-cursor")).toBeHidden();

  await page.mouse.up();
  await expect(line).toHaveCount(0);
  await expect.poll(async () => blocks.nth(3).textContent()).toBe(moved);
});

test("a nested drop's line starts a step in; over itself, none", async ({ page }) => {
  // a drop into a block draws its line 32 px in from that block; a block held over itself shows nothing and stays
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/");
  const editor = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = editor.locator(":scope > :not([data-node=title])");
  const handle = page.getByRole("button", { name: "Block options" });
  const line = page.locator('[data-slot="editor-drop-indicator"]');
  const into = editor.locator("[data-drop-target]");
  const before = await blocks.allTextContents();
  const first = (await blocks.nth(0).boundingBox())!;
  await page.mouse.move(first.x + 30, first.y + 8);
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - first.y)).toBeLessThan(30);
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // The browser sends dragover again while the pointer rests; a last small move stands in for it.
  const hover = async (index: number, x: number) => {
    const target = (await blocks.nth(index).boundingBox())!;
    await page.mouse.move(target.x + x, target.y + target.height - 3, { steps: 6 });
    await page.mouse.move(target.x + x + 1, target.y + target.height - 3);
    return target;
  };
  // Between blocks, the line starts where the look puts it against the block.
  const top = await hover(3, 8);
  await expect(line).toHaveCount(1);
  const offset = (await line.boundingBox())!.x - top.x;
  // Over a list item's text, the drop goes into it.
  await hover(2, 100);
  await expect(into).toHaveCount(1);
  const parent = (await into.boundingBox())!;
  await expect.poll(async () => Math.round((await line.boundingBox())!.x - offset - parent.x)).toBe(32);
  await hover(0, 200);
  await expect(line).toHaveCount(0);
  await expect(into).toHaveCount(0);
  await page.mouse.up();
  expect(await blocks.allTextContents()).toEqual(before);
});

test("a block dragged near its box's edge scrolls the box", async ({ page }) => {
  // an editor in a scrolling box scrolls from the box's own edges, 70 px in, however far the window's are
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/");
  const editor = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const scroller = editor.locator("xpath=ancestor::*[contains(@class, 'overflow-y-auto')][1]");
  const first = (await editor.locator(":scope > :not([data-node=title])").nth(0).boundingBox())!;
  const handle = page.getByRole("button", { name: "Block options" });
  await page.mouse.move(first.x + 30, first.y + 8);
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - first.y)).toBeLessThan(30);
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const box = (await scroller.boundingBox())!;
  // Outside the zone, nothing scrolls; inside it, the box does.
  await page.mouse.move(first.x + 40, box.y + box.height - 90, { steps: 8 });
  await page.waitForTimeout(200);
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(0);
  await page.mouse.move(first.x + 40, box.y + box.height - 40, { steps: 4 });
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(20);
  await page.mouse.up();
});

// Lists as lists of items (`ul > li`) and as items that are blocks of their own (`[data-list-kind]`).
for (const { lists, url, region } of [
  { lists: "nested", url: "/examples/page-editor/", region: null },
  { lists: "flat", url: "/", region: "Notion" },
]) {
  test(`a numbered item dropped above bullets stays one, ${lists}`, async ({ page }) => {
    // dragged by its grip to the line above a bulleted list, a numbered item lands there, still numbered, not as a bullet
    await page.goto(url);
    const editor = (region ? page.getByRole("region", { name: region }) : page).getByLabel("Page text").first();
    const handle = page.getByRole("button", { name: "Block options" });
    const line = page.locator('[data-slot="editor-drop-indicator"]');
    await editor.locator(":scope > p").last().click();
    await page.keyboard.press("End");
    for (const key of ["Enter", "- bullet a", "Enter", "bullet b", "Enter", "Enter", "1. num one", "Enter", "num two"])
      await (key === "Enter" ? page.keyboard.press(key) : page.keyboard.type(key));
    // The top-level block the bullets start with: their list, or the first bullet.
    const bullets = editor.locator(":scope > *", { hasText: "bullet a" });
    const item = editor.getByText("num two", { exact: true });
    // In the middle of the window, so the drag above the list stays inside it; measured once still,
    // as the last key's scroll to the caret can land after this one.
    await bullets.evaluate((list) => list.scrollIntoView({ block: "center", behavior: "instant" }));

    const box = await positioned(item);
    await page.mouse.move(box.x + 30, box.y + box.height / 2);
    await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
    const from = (await handle.boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    const target = (await bullets.boundingBox())!;
    // At the bullets' left edge, nearer their own top than a first item's, which is set in.
    await page.mouse.move(target.x + 4, target.y - 2, { steps: 10 });
    // The browser sends dragover again while the pointer rests; a last small move stands in for it.
    await page.mouse.move(target.x + 5, target.y - 2);
    // The line is along the top of the bullets, as wide as they are: above them, not inside before the first.
    await expect(line).toHaveCount(1);
    const drawn = (await line.boundingBox())!;
    expect(Math.abs(drawn.y + drawn.height / 2 - target.y)).toBeLessThan(8);
    expect(Math.abs(drawn.width - target.width)).toBeLessThan(2);

    await page.mouse.up();
    await expect(line).toHaveCount(0);
    // The top-level block holding it is numbered, and the bullets come right after it.
    const landed = () =>
      editor.evaluate((el) => {
        const block = [...el.children].find((child) => child.textContent === "num two");
        const numbered = block?.tagName === "OL" || block?.getAttribute("data-list-kind") === "ordered";
        return [numbered, block?.nextElementSibling?.textContent?.startsWith("bullet a")];
      });
    await expect.poll(landed).toEqual([true, true]);
  });
}

test("a block dragged to the window's edge scrolls the page", async ({ page }) => {
  // near the bottom edge the page scrolls under the drag, faster than the browser's own sliver, and stops when the drag ends
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto("/examples/page-editor/");
  const editor = page.getByLabel("Page text").first();
  const handle = page.getByRole("button", { name: "Block options" });
  const first = (await editor.locator(":scope > *").first().boundingBox())!;
  await page.mouse.move(first.x + 30, first.y + 8);
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(first.x + 30, 590, { steps: 10 });
  const before = await page.evaluate(() => window.scrollY);
  for (let i = 0; i < 10; i++) await page.mouse.move(first.x + 30 + (i % 2), 590);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 100);
  await page.mouse.up();
});

test("a long drag lands the block where its line was", async ({ page }) => {
  // Bottom paragraph to above a heading, over ten moves, as a hand drags: the block goes where the line said.
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto("/");
  const editor = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = editor.locator(":scope > :not([data-node=title])");
  const handle = page.getByRole("button", { name: "Block options" });
  const line = page.locator("[data-slot=editor-drop-indicator]");
  const texts = () => blocks.evaluateAll((els) => els.map((el) => `${el.tagName} ${el.textContent ?? ""}`));
  const before = await texts();
  const from = before.length - 1 - [...before].reverse().findIndex((text) => text.startsWith("P ") && text.length > 2);
  const heading = before.findIndex((text, i) => i > 1 && /^H[1-3] /.test(text));
  expect([from > heading, heading > 0]).toEqual([true, true]);

  const box = await positioned(blocks.nth(from));
  await page.mouse.move(box.x + 30, box.y + 8);
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
  const grip = await positioned(handle);
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  const target = await positioned(blocks.nth(heading));
  // At the heading's left edge, where a drop is between blocks rather than in the item above.
  await page.mouse.move(target.x + 4, target.y + 3, { steps: 10 });
  await page.mouse.move(target.x + 5, target.y + 3);
  await expect(line).toHaveCount(1);
  const drawn = (await line.boundingBox())!;
  // Along the heading's top, as wide as it: between the blocks, not in the item above.
  expect([Math.abs(drawn.y + drawn.height / 2 - target.y) < 12, Math.abs(drawn.width - target.width) < 2]).toEqual([true, true]);
  await page.mouse.up();

  const moved = before[from]!;
  const after = [...before.slice(0, heading), moved, ...before.slice(heading).filter((_, i) => i + heading !== from)];
  await expect.poll(texts).toEqual(after);
});
