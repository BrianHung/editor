import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";

/*
 * A folded toggle hides every block under it, whatever the block's own `display` and whatever the
 * look: folding is state, in the stylesheets' last layer (`editor-components.state`).
 */

const BLOCKS = [
  '<aside data-node="callout"><p>in callout</p></aside>',
  "<pre><code>in code</code></pre>",
  "<blockquote><p>in quote</p></blockquote>",
  "<table><tr><td><p>in table</p></td></tr></table>",
  "<ol><li><p>in numbered</p></li></ol>",
  "<ul><li><p>in bulleted</p></li></ul>",
  "<h3>in heading</h3>",
  "<p>in paragraph</p>",
].join("");

async function paste(text: Locator, html: string) {
  await text.evaluate((el, html) => {
    const data = new DataTransfer();
    data.setData("text/html", html);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);
}

/** A toggle of `kind` at the end of `text`, holding every kind of block, folded; what of them still shows. */
async function shownWhenFolded(page: Page, text: Locator, kind: string) {
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  await text.locator(":scope > p").last().click();
  await page.keyboard.press(`${mod}+ArrowRight`);
  await page.keyboard.press("Enter");
  await page.keyboard.type(`/${kind}`);
  await expect(page.getByRole("option").first()).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.type("Fold me");
  await page.keyboard.press("Enter");
  await paste(text, BLOCKS);
  await expect(text.getByText("in paragraph")).toBeVisible();
  await text.getByText("Fold me").click();
  await page.keyboard.press(`${mod}+Enter`);
  await expect(text.locator("[data-folded]")).toHaveCount(1);
  return text.evaluate((el) =>
    [...el.querySelectorAll("[data-folded] *")]
      .filter((node) => /^in /.test(node.textContent ?? "") && node.children.length === 0 && (node as HTMLElement).offsetHeight > 0)
      .map((node) => node.textContent),
  );
}

for (const [where, label] of [
  ["/examples/page-editor/", ""],
  ["/gallery/", "Notion"],
  ["/gallery/", "Slack"],
] as const) {
  test(`a folded toggle hides its blocks: ${label || "default look"}`, async ({ page }) => {
    // every kind of block inside a folded toggle list and a folded toggle heading is hidden, in each look
    for (const kind of ["toggle list", "toggle heading 2"]) {
      await page.goto(where);
      if (label) await page.getByRole("tab", { name: label, exact: true }).click();
      const text = page.getByRole("textbox", { name: label === "Slack" ? "Slack page editor" : "Page text" }).first();
      expect(await shownWhenFolded(page, text, kind), kind).toEqual([]);
    }
  });
}
