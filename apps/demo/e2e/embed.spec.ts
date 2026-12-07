import { expect, type Locator, type Page, test } from "@playwright/test";
import { positioned } from "./position";

/** Drag `block` by its handle to a point in `target`, with the pointer, as a person would. */
async function dragBlock(page: Page, block: Locator, target: Locator, y: (box: { height: number }) => number) {
  // From the margin beside it, as a selected frame takes the pointer's moves itself.
  const box = (await block.boundingBox())!;
  await page.mouse.move(box.x - 16, box.y + 20);
  const handle = page.getByRole("button", { name: "Block options" });
  // The handle has come over to this block.
  await expect.poll(async () => ((await handle.boundingBox())?.y ?? -1) - box.y).toBeGreaterThanOrEqual(0);
  await expect.poll(async () => ((await handle.boundingBox())?.y ?? Infinity) - box.y).toBeLessThan(40);
  const from = await positioned(handle);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const to = (await target.boundingBox())!;
  await page.mouse.move(to.x + 40, to.y + y(to), { steps: 8 });
  await page.mouse.up();
}

// Tall enough that the drags' starts and ends are on screen together.
test.use({ viewport: { width: 1280, height: 1600 } });

test("/embed takes a link and embeds it; its handle drags it, and drags it again", async ({ page }) => {
  await page.goto("/examples/embed/");
  const editor = page.getByLabel("Embed demo");
  // Clear of the sticky header.
  await editor.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 120));
  const blocks = editor.locator(":scope > *");
  const embeds = editor.locator("[data-embed]");
  await expect(embeds).toHaveCount(1);

  await editor.locator(":scope > p").last().click();
  await page.keyboard.type("/embed");
  await page.keyboard.press("Enter");
  const field = page.getByRole("textbox", { name: "Link" });
  await expect(field).toBeFocused();
  await field.fill("youtu.be/dQw4w9WgXcQ");
  await page.keyboard.press("Enter");
  const added = embeds.nth(1);
  await expect(added).toHaveAttribute("data-provider", "youtube");
  await expect(added.locator("iframe")).toHaveAttribute("sandbox", /allow-scripts/);

  const order = () => blocks.evaluateAll((els) => els.map((el) => (el.matches("[data-embed]") ? el.getAttribute("data-url") : el.tagName)));

  // Over the first block's top, so the new embed lands first.
  await dragBlock(page, added, blocks.first(), () => 4);
  await expect.poll(async () => (await order())[0]).toContain("dQw4w9WgXcQ");

  // A second drag still works: the moved embed goes back below the first paragraph.
  await dragBlock(page, embeds.first(), editor.locator(":scope > p").first(), (box) => box.height - 4);
  await expect.poll(async () => (await order()).findIndex((b) => b?.includes("dQw4w9WgXcQ"))).toBeGreaterThan(0);
});
