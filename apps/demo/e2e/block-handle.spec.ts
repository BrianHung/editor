import { expect, test } from "@playwright/test";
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

test("a numbered item dropped above bullets stays its own list", async ({ page }) => {
  // dragged by its grip to the line above a bulleted list, a numbered item lands there as its own numbered list, not a bullet
  await page.goto("/examples/page-editor/");
  const editor = page.getByLabel("Page text").first();
  const handle = page.getByRole("button", { name: "Block options" });
  const line = page.locator('[data-slot="editor-drop-indicator"]');
  await editor.locator(":scope > p").last().click();
  await page.keyboard.press("End");
  for (const key of ["Enter", "- bullet a", "Enter", "bullet b", "Enter", "Enter", "1. num one", "Enter", "num two"])
    await (key === "Enter" ? page.keyboard.press(key) : page.keyboard.type(key));
  const bullets = editor.locator(":scope > ul", { hasText: "bullet a" });
  const item = editor.locator("li", { hasText: "num two" }).locator("p");
  // In the middle of the window, so the drag above the list stays inside it.
  await bullets.evaluate((list) => list.scrollIntoView({ block: "center" }));

  const box = (await item.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + box.height / 2);
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const list = (await bullets.boundingBox())!;
  // At the list's left edge, nearer its own top than its first item's, which is set in.
  await page.mouse.move(list.x + 4, list.y - 2, { steps: 10 });
  // The browser sends dragover again while the pointer rests; a last small move stands in for it.
  await page.mouse.move(list.x + 5, list.y - 2);
  // The line is along the top of the list, as wide as it: above it, not inside it before its first item.
  await expect(line).toHaveCount(1);
  const drawn = (await line.boundingBox())!;
  expect(Math.abs(drawn.y + drawn.height / 2 - list.y)).toBeLessThan(8);
  expect(Math.abs(drawn.width - list.width)).toBeLessThan(2);

  await page.mouse.up();
  await expect(line).toHaveCount(0);
  await expect
    .poll(() => item.evaluate((p) => [p.closest("li")!.parentElement!.tagName, p.closest("li")!.parentElement!.nextElementSibling?.textContent]))
    .toEqual(["OL", "bullet abullet b"]);
});
