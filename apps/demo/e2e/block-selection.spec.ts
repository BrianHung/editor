import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { focusSettled, lineEnd, lineStart } from "./keys";
import { positioned } from "./position";

test("selected blocks move and delete together", { tag: "@landing" }, async ({ page, browserName }) => {
  // blocks selected from the keyboard or a box in the margin move together by the handle, and delete together
  test.skip(browserName === "webkit", "The handle drags with HTML5 drag and drop, which this test drives in Chromium only.");
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = text.locator(":scope > :not([data-node=title])");
  const selected = text.locator("[data-block-selected]");
  const texts = () => blocks.evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  // A paragraph, "This week", two to-dos, "Launch", …
  const [, week, first, second, launch] = await texts();

  // Escape selects the block with the cursor, Shift-↓ takes in the next.
  await text.getByText(first!).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(selected).toHaveText([first!, second!]);

  // Dragged by either one's handle, both land below "Launch": over the second, the handle is the
  // selection's, at the first.
  const handle = page.getByRole("button", { name: "Block options" });
  const box = (await blocks.nth(3).boundingBox())!;
  const start = (await blocks.nth(2).boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 8);
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - start.y)).toBeLessThan(30);
  const grip = await positioned(handle);
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  const target = (await blocks.nth(4).boundingBox())!;
  await page.mouse.move(target.x + 60, target.y + target.height - 2, { steps: 10 });
  await page.mouse.up();
  await expect.poll(async () => (await texts()).slice(1, 5)).toEqual([week, launch, first, second]);

  // A box dragged from the right margin across the first two blocks selects them; Backspace deletes them.
  await page.mouse.click(10, 10);
  const top = (await blocks.nth(0).boundingBox())!;
  const next = (await blocks.nth(1).boundingBox())!;
  await page.mouse.move(top.x + top.width + 40, top.y + 4);
  await page.mouse.down();
  await page.mouse.move(top.x + top.width - 40, next.y + 10, { steps: 8 });
  await page.mouse.up();
  await expect(selected).toHaveCount(2);
  await page.keyboard.press("Backspace");
  await expect.poll(async () => (await texts())[0]).toBe(launch);
});

test("a margin box near the bottom scrolls the page", async ({ page }) => {
  // a box held near the bottom of the page scrolls it, taking in the blocks it brings into view
  await page.goto("/");
  const scene = page.getByRole("region", { name: "Notion" });
  const text = scene.getByLabel("Page text");
  await text.locator("p").last().click();
  for (let i = 0; i < 30; i++) await page.keyboard.type(`Line ${i}\n`);
  const scroller = text.locator("xpath=ancestor::div[contains(@class, 'overflow-y-auto')][1]");
  await scroller.evaluate((el) => el.scrollTo({ top: 0 }));
  await scene.evaluate((el) => el.scrollIntoView({ block: "end", behavior: "instant" }));
  const first = (await text.locator(":scope > :not([data-node=title])").first().boundingBox())!;
  const view = (await scroller.boundingBox())!;
  await page.mouse.move(first.x + first.width + 12, first.y + 4);
  await page.mouse.down();
  await page.mouse.move(first.x + first.width - 40, view.y + view.height - 8, { steps: 8 });
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(200);
  await page.mouse.up();
  const selected = text.locator("[data-block-selected]");
  expect(await selected.count()).toBeGreaterThan(10);
  await expect(selected.first()).toHaveText((await text.locator(":scope > :not([data-node=title])").first().textContent())!);
});

/** The Notion page's text, with its second and third blocks selected as blocks; their texts. */
async function selectTwo(page: Page) {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = text.locator(":scope > :not([data-node=title])");
  const texts = () => blocks.evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  const [, , first, second] = await texts();
  await text.getByText(first!).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(text.locator("[data-block-selected]")).toHaveText([first!, second!]);
  return { text, texts, first: first!, second: second! };
}

test("an IME over selected blocks types after them", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "The IME is driven through Chrome's DevTools protocol.");
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  const blocks = text.locator(":scope > :not([data-node=title])");
  const texts = () => blocks.evaluateAll((els) => els.map((el) => el.textContent ?? ""));
  const [, , first, second] = await texts();
  await text.getByText(first!).click();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Shift+ArrowDown");
  await expect(text.locator("[data-block-selected]")).toHaveText([first!, second!]);
  // As a Japanese IME types in Chrome: the key it takes (229), then a composition, open.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.dispatchKeyEvent", { type: "rawKeyDown", windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229, key: "Process" });
  await cdp.send("Input.imeSetComposition", { text: "か", selectionStart: 1, selectionEnd: 1 });
  await expect.poll(async () => (await texts()).slice(2, 4)).toEqual([first, `${second}か`]);
});

test("Android Backspace over selected blocks deletes them", async ({ page }) => {
  // Android's Backspace over selected blocks deletes them: keydown 229 for every key, then the deletion as beforeinput
  const { text, texts, first, second } = await selectTwo(page);
  const before = await texts();
  // As Gboard sends it: a keydown that names no key, then what the key does.
  const prevented = await text.evaluate((el) => {
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Unidentified", keyCode: 229, bubbles: true, cancelable: true }));
    const deletion = new InputEvent("beforeinput", { inputType: "deleteContentBackward", bubbles: true, cancelable: true });
    el.dispatchEvent(deletion);
    return deletion.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await expect.poll(texts).toEqual(before.filter((t) => t !== first && t !== second));
});

test("a box in the padding selects the blocks beside it", async ({ page }) => {
  // in a padded editor, a box dragged in the padding selects the blocks beside it, and one above them selects none
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  // A page with room around its text, as a host lays one out: the blocks sit inside the padding.
  await text.evaluate((el) => {
    el.style.padding = "48px 160px";
  });
  const blocks = text.locator(":scope > :not([data-node=title])");
  const selected = text.locator("[data-block-selected]");
  const editor = (await text.boundingBox())!;
  const first = (await blocks.nth(0).boundingBox())!;
  const second = (await blocks.nth(1).boundingBox())!;
  expect(first.x - editor.x).toBeGreaterThanOrEqual(150);

  // Down the left padding, beside the first two blocks.
  await page.mouse.move(editor.x + 20, first.y + 4);
  await page.mouse.down();
  await page.mouse.move(editor.x + 60, second.y + 10, { steps: 8 });
  await page.mouse.up();
  await expect(selected).toHaveCount(2);
  await expect(selected).toHaveText([(await blocks.nth(0).textContent())!, (await blocks.nth(1).textContent())!]);

  // Only in the padding above the title: no block. A box that crosses none keeps the selection from
  // before it, so that is the cursor in the text.
  await blocks.nth(1).click();
  await expect(selected).toHaveCount(0);
  // The click can scroll the page: measure the editor where it is now.
  const now = (await text.boundingBox())!;
  await page.mouse.move(now.x + 20, now.y + 4);
  await page.mouse.down();
  await page.mouse.move(now.x + 60, now.y + 40, { steps: 8 });
  await expect(page.locator("[data-slot=block-selection-band]")).toBeVisible();
  await expect(selected).toHaveCount(0);
  await page.mouse.up();
});

test("a second Escape clears the selected blocks", async ({ page }) => {
  // a second Escape clears the selected blocks, as Notion's does: none stays selected
  const { text } = await selectTwo(page);
  await page.keyboard.press("Escape");
  await expect(text.locator("[data-block-selected]")).toHaveCount(0);
  await expect(text).not.toBeFocused();
});

test("Shift-↑ steps into an open toggle line by line", async ({ page }) => {
  // Shift-↑ from the block under an open toggle steps into it, taking its last line first, then each line above, then the toggle
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("Some words");
  await focusSettled(page);
  await page.keyboard.press(lineStart);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.type("> Details");
  await page.keyboard.press("Enter");
  await page.keyboard.type("inside");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- item");
  await text.getByText("Some words").click();
  await page.keyboard.press("Escape");
  const selected = text.locator("[data-block-selected]");
  await expect(selected).toHaveText(["Some words"]);
  await page.keyboard.press("Shift+ArrowUp");
  await expect(selected).toHaveText(["item", "Some words"]);
  await page.keyboard.press("Shift+ArrowUp");
  await expect(selected).toHaveText(["inside", "item", "Some words"]);
  await page.keyboard.press("Shift+ArrowUp");
  await expect(selected).toHaveText([/^Details/, "Some words"]);
  await page.keyboard.press("Shift+ArrowDown");
  await expect(selected).toHaveText(["inside", "item", "Some words"]);
});

test("Shift-↑ from a toggle takes the nested line above", async ({ page }) => {
  // Shift-↑ from a toggle selected from inside takes in the nested line above it alone, then its parent, as Notion's
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("> Details");
  await page.keyboard.press("Enter");
  await page.keyboard.type("inside");
  await text.getByText("Launch when").click();
  await focusSettled(page);
  await page.keyboard.press(lineEnd);
  await page.keyboard.press("Enter");
  await page.keyboard.type("- first");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("nested");
  await text.getByText("inside", { exact: true }).click();
  await page.keyboard.press("Escape");
  const selected = text.locator("[data-block-selected]");
  await expect(selected).toHaveText(["inside"]);
  await page.keyboard.press("Shift+ArrowUp");
  await expect(selected).toHaveText([/^Details/]);
  await page.keyboard.press("Shift+ArrowUp");
  await expect(selected).toHaveText(["nested", /^Details/]);
  await page.keyboard.press("Shift+ArrowUp");
  await expect(selected).toHaveText([/^first/, /^Details/]);
});

test("a click beside any page editor's text puts the caret there", async ({ page }) => {
  // a press beside a page editor's text, on its padding, the page around it, or the page beyond the window's edge, puts the caret in the text and throws nothing, in every look
  for (const [where, look] of [
    ["/examples/page-editor/", ""],
    ...["Notion", "Linear", "Slack", "Claude", "ChatGPT"].map((look) => ["/gallery/", look] as const),
  ] as const) {
    await page.goto(where);
    if (look) await page.getByRole("tab", { name: look, exact: true }).click();
    const text = page.getByRole("textbox", { name: look ? `${look} page editor` : "Page text" }).first();
    await text.scrollIntoViewIfNeeded();
    const line = (await text.locator(":scope > p").first().boundingBox())!;
    const editor = (await text.boundingBox())!;
    // Right of the line: the block handle takes a press on its left.
    const presses: [number, number][] = [
      [line.x + line.width + 16, line.y + line.height / 2],
      [line.x + 40, editor.y + editor.height - 0.5],
    ];
    for (const [x, y] of presses) {
      await text.blur();
      await page.mouse.click(x, y);
      await expect(text, look || "default look").toBeFocused();
    }
    // The editor's top half scrolled out of the window: a press above the window's edge, in the
    // editor's band, lands on the page itself (`<html>`).
    await text.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top + 40));
    await text.blur();
    await page.mouse.click(line.x + 40, -5);
    await expect(text, look || "default look").toBeFocused();
  }
});
