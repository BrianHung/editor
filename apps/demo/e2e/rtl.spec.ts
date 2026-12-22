import { expect, test } from "@playwright/test";
import { docEnd } from "./keys";
import { positioned } from "./position";

// `?dir=rtl` lays a page out right to left. The editors read their direction from the DOM, so
// what has a side follows it: the arrows that leave an atom, the block handle and the menus.

test("RTL: ← leaves an inline equation forward, → enters it", async ({ page }) => {
  // in right-to-left text, ← goes forward out of an inline equation and → back into it
  await page.goto("/examples/math/?dir=rtl");
  const editor = page.getByLabel("Math demo, edited in place", { exact: true });
  await editor.locator("p").last().click();
  await page.keyboard.press(docEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.type("א $xy$ב");
  const line = editor.locator("p").last();
  const equation = line.locator("[data-node=math_inline]");
  await expect(equation).toHaveCount(1);
  // → is backward: over ב, then into the equation at its end.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(equation).toHaveAttribute("data-editing", "in-place");
  // ← is forward: out of the equation's end, before ב.
  await page.keyboard.press("ArrowLeft");
  await expect(equation).not.toHaveAttribute("data-editing");
  await page.keyboard.type("ג");
  // The line as typed, the equation as its source in dollar signs.
  const typed = () =>
    line.evaluate((node) => {
      const copy = node.cloneNode(true) as Element;
      for (const math of copy.querySelectorAll("[data-node=math_inline]")) math.replaceWith(`$${math.querySelector("[data-slot=math-source]")?.textContent}$`);
      return copy.textContent;
    });
  await expect.poll(typed).toBe("א $xy$גב");
});

test("RTL: the block handle and slash menu sit on the right", { tag: "@landing" }, async ({ page }) => {
  // in right-to-left text, the block handle sits on the right and the slash menu opens from the right
  await page.goto("/?dir=rtl");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const paragraph = text.locator(":scope > p").first();
  const block = (await paragraph.boundingBox())!;
  await page.mouse.move(block.x + block.width - 40, block.y + 8);
  const handle = await positioned(page.getByRole("button", { name: "Block options" }));
  expect(handle.x).toBeGreaterThanOrEqual(block.x + block.width - 1);

  await text.locator(":scope > p").last().click();
  await text.evaluate((el) => (getSelection()?.focusNode?.parentElement ?? el).scrollIntoView({ block: "center" }));
  await page.keyboard.type(" /");
  const chip = (await text.locator("[data-autocomplete-query]").boundingBox())!;
  const menu = await positioned(page.getByRole("listbox", { name: "Blocks" }));
  // Its right edge on the chip's, as its left edge is in left-to-right text.
  expect(Math.abs(menu.x + menu.width - (chip.x + chip.width))).toBeLessThan(3);
});

test("RTL: ← opens a block menu's submenu, → closes it", async ({ page }) => {
  // in right-to-left text the menu's keys follow its chevrons, and its shortcuts and counts still read left to right
  await page.goto("/?dir=rtl");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.press("ControlOrMeta+/");
  const menu = page.getByRole("menu", { name: "Block" });
  // ⌘ left of D, as on the key caps.
  const keys = menu.getByRole("menuitem", { name: "Duplicate" }).locator("[data-slot=editor-menu-shortcut] > kbd");
  await expect(keys).toHaveText(["⌘", "D"]);
  expect((await keys.first().boundingBox())!.x).toBeLessThan((await keys.last().boundingBox())!.x);
  await expect(menu.locator("[data-slot=block-menu-footer] bdi")).toHaveText(/^\d+ words?, \d+ characters?$/);
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Turn into" })).toHaveAttribute("data-highlighted", "");
  const submenu = page.locator("[data-menu=turn-into]");
  await page.keyboard.press("ArrowRight");
  await expect(submenu).toHaveCount(0);
  await page.keyboard.press("ArrowLeft");
  await expect(submenu).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(submenu).toHaveCount(0);
  await expect(menu).toBeVisible();
});
