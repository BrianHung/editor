import { expect, test } from "@playwright/test";
import { positioned } from "./position";

test("the handle follows the hovered block and centres on its first line; its menu moves the block", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const options = page.getByRole("button", { name: "Block options" });
  const blocks = text.locator(":scope > :not([data-page-title])");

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

  // The heading, moved down one block from its menu, keeps the text focused.
  const heading = text.locator(":scope > h3").first();
  const before = await blocks.evaluateAll((els) => els.map((el) => el.tagName));
  await heading.hover();
  await options.click();
  await page.getByRole("menuitem", { name: /move down/i }).click();
  const after = await blocks.evaluateAll((els) => els.map((el) => el.tagName));
  expect(after.indexOf("H3")).toBe(before.indexOf("H3") + 1);
  await expect(text).toBeFocused();
});

test("a block dropped just above the first block or below the last goes first or last", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1600 });
  await page.goto("/");
  const editor = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = editor.locator(":scope > :not([data-page-title])");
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

test("a block dragged by its handle shows a line between blocks where it will land, gone on the drop", async ({ page }) => {
  await page.goto("/");
  const editor = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = editor.locator(":scope > :not([data-page-title])");
  const handle = page.getByRole("button", { name: "Block options" });
  const line = page.locator('[data-slot="editor-drop-indicator"]');
  const moved = (await blocks.nth(0).textContent())!;

  const box = (await blocks.nth(0).boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 8);
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // Into the lower half of the fourth block: the line is between its text and the next block, as
  // wide as the block.
  const target = (await blocks.nth(3).boundingBox())!;
  const words = (await blocks.nth(3).locator("p").last().boundingBox())!;
  const next = (await blocks.nth(4).boundingBox())!;
  await page.mouse.move(target.x + 60, target.y + target.height - 2, { steps: 10 });
  // The browser sends dragover again while the pointer rests; a last small move stands in for it.
  await page.mouse.move(target.x + 61, target.y + target.height - 2);
  await expect(line).toHaveCount(1);
  const drawn = (await line.boundingBox())!;
  const middle = drawn.y + drawn.height / 2;
  expect(middle).toBeGreaterThan(words.y + words.height - 4);
  expect(middle).toBeLessThan(next.y + 4);
  expect(Math.abs(drawn.width - target.width)).toBeLessThan(2);
  await expect(page.locator(".editor-drop-cursor")).toBeHidden();

  await page.mouse.up();
  await expect(line).toHaveCount(0);
  await expect.poll(async () => blocks.nth(3).textContent()).toBe(moved);
});
