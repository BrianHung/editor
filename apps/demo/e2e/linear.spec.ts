import { expect, type Page, test } from "@playwright/test";
import { docEnd, focusSettled, lineEnd, selectToLineStart } from "./keys";
import { positioned, toMiddle } from "./position";

/** The Linear scene's comment box, empty and focused. */
async function comment(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear" }).click();
  const scene = page.getByRole("region", { name: "Linear" });
  const box = scene.getByRole("textbox").last();
  await box.click();
  return { scene, box };
}

test("Linear: a description's headings are 22, 19 and 17px, 48, 32 and 24px under the text above; text sits 16px under a title, 6px under a subheading", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear" }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByRole("textbox", { name: "Issue description" });
  await text.click();
  await focusSettled(page);
  await page.keyboard.press(docEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter"); // out of the list it ends with
  for (const line of ["# One", "under one", "## Two", "under two", "### Three", "under three"]) {
    await page.keyboard.type(line);
    await page.keyboard.press("Enter");
  }
  await page.keyboard.press("Backspace");
  const blocks = text.locator(":scope > *");
  const css = () =>
    blocks.evaluateAll((els) =>
      els
        .slice(els.findIndex((el) => el.textContent === "One"))
        .slice(0, 6)
        .map((el) => `${el.tagName} ${getComputedStyle(el).fontSize} ${getComputedStyle(el).marginTop}`),
    );
  await expect.poll(css).toEqual(["H1 22px 48px", "P 15px 16px", "H2 19px 32px", "P 15px 16px", "H3 17px 24px", "P 15px 6px"]);
});

test("Linear: / opens its blocks below the caret, and marks the query", async ({ page }) => {
  // A window with room under the comment box, which ends the scene.
  await page.setViewportSize({ width: 1280, height: 1000 });
  const { box } = await comment(page);
  await toMiddle(box);
  await page.keyboard.type("/numb");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("option")).toHaveText([/Numbered list/]);
  await expect(box.locator("[data-autocomplete-query]")).toHaveText("/numb");
  const caret = (await box.boundingBox())!;
  expect((await positioned(menu)).y).toBeGreaterThan(caret.y);
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await expect(box).toHaveText("/numb");
  await expect(box.locator("[data-autocomplete-query]")).toHaveCount(0);
});

test("Linear: Enter in the comment box's menu picks the block and sends nothing", async ({ page }) => {
  const { scene, box } = await comment(page);
  const before = await scene.locator("article").count();
  await page.keyboard.type("/numb");
  await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option")).toHaveText([/Numbered list/]);
  await page.keyboard.press("Enter");
  await expect(box.locator("ol")).toHaveCount(1);
  await expect(scene.locator("article")).toHaveCount(before);
});

test("Linear: Enter with no results keeps the text and sends nothing", async ({ page }) => {
  const { scene, box } = await comment(page);
  const before = await scene.locator("article").count();
  await page.keyboard.type("/zzzz");
  // Shown beside the list, which holds only options, and said by the editor's live region.
  await expect(page.getByText("No results found")).toBeVisible();
  await expect(page.locator("[data-autocomplete-status]", { hasText: "Blocks, no results" })).toHaveCount(1);
  await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(box).toHaveText("/zzzz");
  await expect(scene.locator("article")).toHaveCount(before);
});

test("Linear: a mention is one atom, and one Backspace deletes it", async ({ page }) => {
  const { box } = await comment(page);
  await page.keyboard.type("hi @gra");
  await expect(page.getByRole("listbox", { name: "People" })).toContainText("Users");
  await page.keyboard.press("Enter");
  await expect(box.locator("[data-mention]")).toHaveText("@Grace Hopper");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(box.locator("[data-mention]")).toHaveCount(0);
  await expect(box).toHaveText("hi ");
});

test("Linear: ⌘⇧9 makes a numbered list", async ({ page }) => {
  const { box } = await comment(page);
  await page.keyboard.type("one");
  await page.keyboard.press("ControlOrMeta+Shift+9");
  await expect(box.locator("ol li")).toHaveText("one");
});

test("Linear: the selection toolbar runs in Linear's order", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear" }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description");
  await text.locator("p").first().click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.press(selectToLineStart);
  const bar = page.getByRole("toolbar", { name: "Formatting" });
  await expect(bar).toBeVisible();
  const labels = () => bar.locator(":scope > *").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  await expect
    .poll(labels)
    .toEqual(["Text style: Regular text", "Bold", "Italic", "Strikethrough", "Underline", "Link", "Quote", "Code", "Code block", "List"]);
  await bar.getByRole("button", { name: /Text style/ }).click();
  await expect(page.getByRole("menuitemradio")).toHaveText([/Regular text/, /Heading 1/, /Heading 2/, /Heading 3/]);
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
});

test("Linear: a code block's line numbers stay put while its code scrolls; Enter on two blank lines at its end leaves it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear" }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description");
  await text.click();
  await focusSettled(page);
  await page.keyboard.press(docEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter"); // out of the list it ends with
  await page.keyboard.type(`\`\`\`const value = ${"long ".repeat(40)};`);
  const pre = text.locator("pre");
  const code = pre.locator("code");
  const gutter = pre.locator("[data-slot=code-gutter]");
  await code.evaluate((el) => {
    el.scrollLeft = 200;
  });
  expect(await code.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect(await pre.evaluate((el) => el.scrollLeft)).toBe(0);
  const [gutterBox, preBox] = [await gutter.boundingBox(), await pre.boundingBox()];
  expect(gutterBox!.x - preBox!.x).toBeLessThan(2);
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  await expect(code).toHaveText(/;$/);
  await expect(text.locator("pre + p")).toHaveText("after");
});

test("Linear: a code block's header ends with Delete, which takes the block out", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Linear" }).click();
  const text = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description");
  await text.locator("p").first().click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.type("```const a = 1;");
  const pre = text.locator("pre");
  await pre.hover();
  const actions = await pre.locator("[data-slot=code-actions] button").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(actions.at(-1)).toBe("Delete code block");
  await pre.getByRole("button", { name: "Delete code block" }).click();
  await expect(pre).toHaveCount(0);
  await expect(text).toBeFocused();
});
