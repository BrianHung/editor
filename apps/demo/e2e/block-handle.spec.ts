import { expect, test } from "@playwright/test";

test("the handle follows the hovered block and centres on its first line; its menu moves the block", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const options = page.getByRole("button", { name: "Block options" });
  const blocks = text.locator(":scope > *");

  for (const i of [0, 1, 2, 4]) {
    const block = blocks.nth(i);
    await block.scrollIntoViewIfNeeded();
    const box = (await block.boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + box.height - 4);
    const line = await block.evaluate((el) => {
      const style = getComputedStyle(el);
      return el.getBoundingClientRect().top + Number.parseFloat(style.paddingTop) + Number.parseFloat(style.lineHeight) / 2;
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
