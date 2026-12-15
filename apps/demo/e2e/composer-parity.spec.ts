import { expect, type Locator, type Page, test } from "@playwright/test";

// The Claude and ChatGPT composers' behaviour against the apps', as measured on claude.ai and
// chatgpt.com: long pastes, leaving code, tables, the blocks each takes, and each app's keys.

/** The style's scene (`nth`: 0 its new chat, 1 its conversation), its box focused. */
async function box(page: Page, style: "Claude" | "ChatGPT", nth = 0) {
  await page.goto(`/gallery/#${style.toLowerCase()}`);
  const scene = page.getByRole("region", { name: style }).nth(nth);
  const text = scene.getByRole("textbox");
  await text.scrollIntoViewIfNeeded();
  await text.click();
  return { scene, text };
}

/** Paste clipboard data at the caret, through a real paste event. */
const paste = (editor: Locator, data: Record<string, string>) =>
  editor.evaluate((el, data) => {
    const clipboard = new DataTransfer();
    for (const [type, value] of Object.entries(data)) clipboard.setData(type, value);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: clipboard, bubbles: true, cancelable: true }));
  }, data);

for (const style of ["Claude", "ChatGPT"] as const) {
  test(`${style}: a paste of 5,000 characters or more is a chip named by its first line, "Pasted · N lines"; Edit puts it back`, async ({ page }) => {
    const { scene, text } = await box(page, style);
    const log = Array.from({ length: 400 }, (_, i) => `Line ${i} of a long pasted log, with enough words to be long`).join("\n");
    await paste(text, { "text/plain": "short" });
    await expect(text).toHaveText("short");
    await paste(text, { "text/plain": log });
    const chip = scene.getByRole("listitem", { name: "Line 0 of a long pasted log, with enough words to be long" });
    await expect(chip).toContainText(/Pasted ·\s*400 lines/);
    await expect(text).toHaveText("short");
    await chip.hover();
    await chip.getByRole("button", { name: /^Edit/ }).click();
    await expect(chip).toHaveCount(0);
    await expect(text.locator(":scope > p")).toHaveCount(400);
  });

  test(`${style}: a pasted table comes in as a Markdown table; a long one as a chip`, async ({ page }) => {
    const { scene, text } = await box(page, style);
    await paste(text, { "text/html": "<table><tr><th>Name</th><th>Age</th></tr><tr><td>Ada</td><td>36</td></tr></table>" });
    await expect(text.locator(":scope > p")).toHaveText(["| Name | Age |", "| --- | --- |", "| Ada | 36 |"]);
    await paste(text, { "text/html": `<table>${"<tr><td>A row of a long table</td><td>with two cells</td></tr>".repeat(200)}</table>` });
    await expect(scene.locator("[data-slot=composer-attachment][data-pasted]")).toContainText(/Pasted ·\s*201 lines/);
    await expect(text.locator(":scope > p")).toHaveCount(3);
  });

  test(`${style}: ↓ at the end of code that ends the message leaves it`, async ({ page }) => {
    const { text } = await box(page, style);
    await page.keyboard.type("```");
    // Claude's fence opens on the line key; ChatGPT's as the third backtick goes in.
    if (style === "Claude") await page.keyboard.press("Shift+Enter");
    await page.keyboard.type("c");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.type("after");
    await expect(text.locator(":scope > *")).toHaveText(["c", "after"]);
  });
}

test("Claude: a closing ``` leaves code", async ({ page }) => {
  const { text } = await box(page, "Claude");
  await page.keyboard.type("```");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("a");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("```");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("after");
  await expect(text.locator(":scope > *")).toHaveText(["a", "after"]);
});

test("ChatGPT: Shift+Enter on a second blank line leaves code", async ({ page }) => {
  const { text } = await box(page, "ChatGPT");
  await page.keyboard.type("```a");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("after");
  await expect(text.locator(":scope > *")).toHaveText(["a", "after"]);
});

test("Claude: ```js and Shift+Enter starts code in that language, highlighted; `> ` quotes; ⌘B and ⌘I do nothing", async ({ page }) => {
  const { text } = await box(page, "Claude");
  await page.keyboard.type("```js");
  await expect(text.locator("pre")).toHaveCount(0);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("const a = 1");
  const code = text.locator("pre");
  await expect(code).toHaveAttribute("data-language", "javascript");
  await expect(code).toHaveText("const a = 1");
  await expect.poll(() => code.locator("[data-code-token]").count()).toBeGreaterThan(0);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("> quoted");
  await expect(text.locator("blockquote")).toHaveText("quoted");
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.press("ControlOrMeta+i");
  await expect(text.locator("strong, em")).toHaveCount(0);
});

test("Claude: undo takes back a word at a time", async ({ page }) => {
  const { text } = await box(page, "Claude");
  await page.keyboard.type("one two three");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(text).toHaveText("one two");
});

test("ChatGPT: `# ` is a heading and `> ` a quote; pasted ones stay so; ⌘E does nothing; Tab in code is a tab", async ({ page }) => {
  const { text } = await box(page, "ChatGPT");
  await page.keyboard.type("# Title");
  await expect(text.locator("h1")).toHaveText("Title");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("> quoted");
  await expect(text.locator("blockquote")).toHaveText("quoted");
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("ControlOrMeta+e");
  await expect(text.locator("code")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await paste(text, { "text/html": "<h2>Plan</h2><blockquote><p>Said</p></blockquote>" });
  await expect(text.locator("h2")).toHaveText("Plan");
  await expect(text.locator("blockquote")).toHaveText("Said");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("```x");
  await page.keyboard.press("Tab");
  await expect(text.locator("pre")).toHaveText("x\t");
});

test("ChatGPT: ↑ in an empty box brings back the last message sent; ↓ goes back to an empty box", async ({ page }) => {
  const { text } = await box(page, "ChatGPT", 1);
  await page.keyboard.type("first prompt");
  await page.keyboard.press("Enter");
  await expect(text).toHaveText("");
  await page.keyboard.press("ArrowUp");
  await expect(text).toHaveText("first prompt");
  await page.keyboard.press("ArrowDown");
  await expect(text).toHaveText("");
});

test("a pasted web address is a link", async ({ page }) => {
  const { text } = await box(page, "Claude");
  await paste(text, { "text/plain": "see https://example.com/docs" });
  await expect(text.locator("a")).toHaveAttribute("href", "https://example.com/docs");
});

test("copied out of the box, the text is a line per block, with list markers", async ({ page }) => {
  const { text } = await box(page, "Claude");
  await page.keyboard.type("plain");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("- item");
  await page.keyboard.press("ControlOrMeta+a");
  const plain = await text.evaluate((el) => {
    const data = new DataTransfer();
    el.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
    return data.getData("text/plain");
  });
  expect(plain).toBe("plain\n- item");
});

test("a scene that throws is kept to its card: the rest of the gallery goes on", async ({ page }) => {
  const { scene } = await box(page, "Claude");
  await page.keyboard.type("hello there");
  // A clear from outside the editor, which sends no beforeinput: React can lose track of its DOM.
  await page.evaluate(() => {
    document.execCommand("selectAll");
    document.execCommand("delete");
  });
  await page.keyboard.type("x");
  await expect(page.getByRole("heading", { name: "Page editor" })).toBeVisible();
  const stopped = page.getByRole("alert").filter({ hasText: "This sample stopped working." });
  await expect(scene.or(stopped).first()).toBeVisible();
});

test("ChatGPT: ⤢ shows once the text runs past a line, makes the box taller, and the box goes back when sent", async ({ page }) => {
  const { scene, text } = await box(page, "ChatGPT");
  const expand = scene.getByRole("button", { name: "Expand" });
  await expect(expand).toBeHidden();
  await page.keyboard.type("one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(expand).toBeVisible();
  const before = (await text.boundingBox())?.height ?? 0;
  await expand.click();
  await expect(expand).toHaveAttribute("aria-pressed", "true");
  await expect(text).toBeFocused();
  expect((await text.boundingBox())?.height ?? 0).toBeGreaterThan(before * 2);
  await page.keyboard.press("Enter");
  await expect(expand).toBeHidden();
  await expect(scene.locator("[data-slot=composer][data-expanded]")).toHaveCount(0);
});

for (const [style, expected] of [
  ["ChatGPT", ["if a:", "    b", "c"]],
  ["Claude", ["if a:\n    b\nc"]],
] as const) {
  test(`${style}: code copied from VS Code comes in as ${style === "ChatGPT" ? "plain lines, its indent kept" : "a code block in its language"}`, async ({
    page,
  }) => {
    const { text } = await box(page, style);
    await paste(text, { "vscode-editor-data": '{"mode":"python"}', "text/plain": "if a:\r\n    b\r\nc" });
    await expect(text.locator(":scope > *")).toHaveText([...expected]);
    await expect(text.locator("pre")).toHaveCount(style === "Claude" ? 1 : 0);
  });
}

test('Claude: with a file in the box and the text focused, the placeholder says "Type / for skills"', async ({ page }) => {
  const { scene, text } = await box(page, "Claude");
  await expect(text).toHaveAttribute("aria-placeholder", "How can I help you today?");
  await paste(text, { "text/plain": "x".repeat(6000) });
  await expect(scene.locator("[data-slot=composer-attachment]")).toHaveCount(1);
  await expect(text).toHaveAttribute("aria-placeholder", "Type / for skills");
});
