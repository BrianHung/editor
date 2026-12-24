import { LOOKS, pasteOver } from "./looks";
import { expect, test } from "./test";

/*
 * Each look right to left (`?dir=rtl`). An equation still reads left to right, isolated from the
 * line around it as code is, and a quote's bar and the room beside it sit on the start side, the right.
 */
for (const look of LOOKS)
  test(`${look.id}: right to left, an equation reads left to right and a quote's room is on the right`, async ({ page }) => {
    await page.goto(look.url.replace(/(\/)(#|$)/, "$1?dir=rtl$2"));
    const text = page.getByRole("textbox", { name: look.label, exact: true });
    await expect(text).toBeVisible();
    await pasteOver(page, text, "<blockquote><p>A quote line</p></blockquote><p>math here</p>");
    await text.locator("p", { hasText: "math here" }).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" $E=mc^2$ ");
    await expect(text.locator("[data-node=math_inline] .katex")).toBeVisible();
    await page.mouse.click(2, 2);

    const order = await text.locator("[data-node=math_inline] .katex-html").evaluate((html) =>
      [...html.querySelectorAll(".base > .mord, .base > .mrel")]
        .map((part) => ({ text: part.textContent, x: part.getBoundingClientRect().x }))
        .sort((a, b) => a.x - b.x)
        .map((part) => part.text)
        .join(""),
    );
    expect(order, "E = mc² from left to right").toMatch(/^E=/);

    const quote = await text.locator("blockquote").evaluate((node) => {
      const range = document.createRange();
      range.selectNodeContents(node.querySelector("p")!);
      const line = range.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      return { start: box.right - line.right, end: line.left - box.left };
    });
    expect(quote.start, "room between the bar and the text, on the right").toBeGreaterThanOrEqual(4);
  });
