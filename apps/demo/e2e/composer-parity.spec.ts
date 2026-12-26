import type { Locator, Page } from "@playwright/test";
import { near, painted } from "./measured";
import { expect, test } from "./test";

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
  test(`${style}: a long paste becomes a chip; Edit restores it`, async ({ page }) => {
    // ${style}: a long paste is a chip named by its first line, ${style === "Claude" ? '"Pasted · N lines"' : '"Show in text field"'}; Edit puts it back
    const { scene, text } = await box(page, style);
    const log = Array.from({ length: 400 }, (_, i) => `Line ${i} of a long pasted log, with enough words to be long`).join("\n");
    await paste(text, { "text/plain": "short" });
    await expect(text).toHaveText("short");
    await paste(text, { "text/plain": log });
    const chip = scene.getByRole("listitem", { name: "Line 0 of a long pasted log, with enough words to be long" });
    await expect(chip).toContainText(style === "Claude" ? /Pasted ·\s*400 lines/ : "Show in text field");
    await expect(text).toHaveText("short");
    await chip.hover();
    await chip.getByRole("button", { name: /^Edit/ }).click();
    await expect(chip).toHaveCount(0);
    await expect(text.locator(":scope > p")).toHaveCount(400);
  });

  test(`${style}: ↓ at the end of final code leaves it`, async ({ page }) => {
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

test("prompt box: a closing ``` leaves code", async ({ page }) => {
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

test("chat box: blank lines stay in code; ``` leaves it", async ({ page }) => {
  const { text } = await box(page, "ChatGPT");
  await page.keyboard.type("```a");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("b");
  await expect(text.locator(":scope > *")).toHaveText(["a\n\n\nb"]);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("```");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("after");
  await expect(text.locator(":scope > *")).toHaveText(["a\n\n\nb", "after"]);
});

test("prompt box: pasted tables become lines or a chip", async ({ page }) => {
  const { scene, text } = await box(page, "Claude");
  await paste(text, { "text/html": "<table><tr><th>Name</th><th>Age</th></tr><tr><td>Ada</td><td>36</td></tr></table>" });
  await expect(text.locator(":scope > p")).toHaveText(["Name\tAge", "Ada\t36"]);
  await paste(text, { "text/html": `<table>${"<tr><td>A row of a long table</td><td>with two cells</td></tr>".repeat(200)}</table>` });
  await expect(scene.locator("[data-slot=composer-attachment][data-pasted]")).toContainText(/Pasted ·\s*200 lines/);
  await expect(text.locator(":scope > p")).toHaveCount(2);
});

test("chat box: a pasted table stays a table or a chip", async ({ page }) => {
  const { scene, text } = await box(page, "ChatGPT");
  await paste(text, { "text/html": "<table><tr><th>Name</th><th>Age</th></tr><tr><td>Ada</td><td>36</td></tr></table>" });
  await expect(text.locator("table tr")).toHaveText(["NameAge", "Ada36"]);
  // A clipboard holds the table as text too, which is what is measured.
  const row = ["A row of a long table", "with two cells"];
  await paste(text, {
    "text/html": `<table>${`<tr><td>${row[0]}</td><td>${row[1]}</td></tr>`.repeat(400)}</table>`,
    "text/plain": Array(400).fill(row.join("\t")).join("\n"),
  });
  await expect(scene.locator("[data-slot=composer-attachment][data-pasted]")).toHaveCount(1);
  await expect(text.locator("table tr")).toHaveCount(2);
});

test("chat box: a pasted URL is a globe chip", async ({ page }) => {
  // ChatGPT: a pasted URL is a globe chip with the whole address, in the text's color, 4.7px after the globe, the caret on its line
  const { scene, text } = await box(page, "ChatGPT");
  await paste(text, { "text/plain": "https://emoji.brianhung.me/docs.md" });
  const chip = text.locator('[data-node=mention][data-kind="link"]');
  await expect(chip).toHaveText("https://emoji.brianhung.me/docs.md");
  // The box stays one row, as ChatGPT's (52px), the caret after the chip rather than on a line of its own.
  expect((await scene.locator("[data-slot=message-composer]").boundingBox())!.height).toBeCloseTo(52, 0);
  const [chipColor, textColor] = await chip.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el.closest("p")!).color]);
  expect(chipColor).toBe(textColor);
  const [globe, address] = await Promise.all([
    chip.locator("[data-slot=mention-icon] svg").boundingBox(),
    chip.locator("[data-slot=mention-label]").boundingBox(),
  ]);
  expect(address!.x - (globe!.x + globe!.width)).toBeCloseTo(4.7, 0);
});

test("chat box: pastes over 10,000 characters become a chip", async ({ page }) => {
  // ChatGPT: a paste under 10,000 characters is text; one past it a chip with the text on its own row under it
  const { scene, text } = await box(page, "ChatGPT");
  await paste(text, { "text/plain": "x".repeat(6000) });
  await expect(scene.locator("[data-slot=composer-attachment]")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await paste(text, { "text/plain": "y".repeat(12000) });
  const chip = scene.locator("[data-slot=composer-attachment]");
  await expect(chip).toHaveCount(1);
  await expect(chip.getByRole("button", { name: /^Edit/ })).toHaveText(/Show in text field/);
  const [c, t] = await Promise.all([chip.boundingBox(), text.boundingBox()]);
  expect(t!.y).toBeGreaterThanOrEqual(c!.y + c!.height);
  expect(t!.x).toBeLessThan(c!.x + 20);
  await chip.getByRole("button", { name: /^Edit/ }).click();
  await expect(chip).toHaveCount(0);
  await expect(text).toHaveText("y".repeat(12000));
});

test("prompt box: the paste chip shows Edit and Remove", async ({ page }) => {
  const { scene, text } = await box(page, "Claude");
  await paste(text, { "text/plain": "z".repeat(6000) });
  const chip = scene.locator("[data-slot=composer-attachment]");
  await chip.hover();
  const [c, name, edit] = await Promise.all([
    chip.boundingBox(),
    chip.locator("[data-slot=composer-attachment-name]").boundingBox(),
    chip.getByRole("button", { name: /^Edit/ }).boundingBox(),
  ]);
  expect(name!.x - c!.x).toBeLessThan(20);
  expect(edit!.y).toBeLessThan(c!.y);
});

test("prompt box: two lines put the text above the buttons", async ({ page }) => {
  const { scene, text } = await box(page, "Claude", 1);
  await page.keyboard.type("one");
  const send = scene.locator("[data-slot=message-composer-send]");
  const oneLine = await send.boundingBox();
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(scene.locator("[data-slot=message-composer][data-multiline]")).toHaveCount(1);
  const [t, s] = await Promise.all([text.boundingBox(), send.boundingBox()]);
  expect(s!.y).toBeGreaterThan(oneLine!.y);
  expect(s!.y).toBeGreaterThanOrEqual(t!.y + t!.height - 1);
});

test("prompt box: Tab in code leaves the box", async ({ page }) => {
  const { text } = await box(page, "Claude");
  await page.keyboard.type("```");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("x");
  await page.keyboard.press("Tab");
  await expect(text).not.toBeFocused();
  await expect(text.locator("pre")).toHaveText("x");
});

for (const style of ["Claude", "ChatGPT"] as const) {
  test(`${style}: while a reply streams, Stop replaces Send`, async ({ page }) => {
    const { scene } = await box(page, style, 1);
    await page.keyboard.type("Tell me more");
    await page.keyboard.press("Enter");
    const stop = scene.getByRole("button", { name: "Stop" });
    await expect(stop).toBeVisible();
    await page.keyboard.type("next");
    await page.keyboard.press("Enter");
    await expect(scene.getByRole("textbox")).toHaveText("next");
    await stop.click();
    await expect(stop).toHaveCount(0);
    await expect(scene.locator("[data-slot=message-composer-send]")).toBeVisible();
  });
}

test("prompt box: reply actions show after the last reply", async ({ page }) => {
  // Claude: a reply's actions show once it has ended, and the mark only under the last reply
  const { scene } = await box(page, "Claude", 1);
  const actions = scene.locator("[data-slot=reply-actions]");
  const replies = await actions.count();
  await expect(scene.locator("[data-slot=reply-mark]")).toHaveCount(1);
  await page.keyboard.type("Tell me more");
  await page.keyboard.press("Enter");
  await expect(scene.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(actions).toHaveCount(replies);
  await expect(scene.locator("[data-slot=reply-mark]")).toHaveCount(1);
  await scene.getByRole("button", { name: "Stop" }).click();
  await expect(actions).toHaveCount(replies + 1);
});

test("prompt box: fenced code, quotes, no ⌘B or ⌘I", async ({ page }) => {
  // Claude: ```js and Shift+Enter starts code in that language; `> ` quotes; ⌘B and ⌘I do nothing
  const { text } = await box(page, "Claude");
  await page.keyboard.type("```js");
  await expect(text.locator("pre")).toHaveCount(0);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("const a = 1");
  const code = text.locator("pre");
  await expect(code).toHaveAttribute("data-language", "javascript");
  await expect(code).toHaveText("const a = 1");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.type("> quoted");
  await expect(text.locator("blockquote")).toHaveText("quoted");
  await page.keyboard.press("Shift+Home");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.press("ControlOrMeta+i");
  await expect(text.locator("strong, em")).toHaveCount(0);
});

test("prompt box: ``` and space open dark code at once", async ({ page }) => {
  // Claude: ``` and a space open code at once, dark in light mode as Claude's, 14/21 on One Dark's panel, in its plain grey
  const { text } = await box(page, "Claude");
  await page.keyboard.type('``` const a = "x"; // hi');
  const code = text.locator("pre");
  await expect(code).toHaveText('const a = "x"; // hi');
  // claude.ai doesn't color code in its box: the box has no highlighter to load.
  await expect(code.locator("[data-code-token]")).toHaveCount(0);
  expect(await code.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color, getComputedStyle(el).borderRadius])).toEqual([
    "rgb(40, 44, 52)",
    "rgb(171, 178, 191)",
    "6px",
  ]);
});

test("chat box: code is highlighted by its look", async ({ page }) => {
  const { text } = await box(page, "ChatGPT");
  await page.keyboard.type("```js");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("const a = 'b'");
  const code = text.locator("pre");
  await expect(code).toHaveText("js\nconst a = 'b'");
  await expect.poll(() => code.locator("[data-code-token]").count()).toBeGreaterThan(0);
});

test("chat box: one-line code takes its own row", { tag: "@landing" }, async ({ page }) => {
  // ChatGPT: code on one line takes the box's own row, full width, its buttons under it, and Expand shows; its colors are ChatGPT's
  const { scene, text } = await box(page, "ChatGPT");
  // ChatGPT's fence opens as the third backtick goes in.
  await page.keyboard.type("```");
  await page.keyboard.type('const a = "x"; // hi');
  const code = text.locator("pre");
  await expect(code).toHaveText('const a = "x"; // hi');
  await expect(scene.getByRole("button", { name: "Expand" })).toBeVisible();
  const composer = (await scene.locator("[data-slot=message-composer]").boundingBox())!;
  const block = (await code.boundingBox())!;
  const send = (await scene.locator("[data-slot=message-composer-send]").boundingBox())!;
  expect(block.width).toBeGreaterThan(composer.width * 0.85);
  expect(send.y).toBeGreaterThan(block.y + block.height);
  // Stacked, the text is at least two of its lines tall, as ChatGPT's: a 127px box.
  expect(composer.height).toBeCloseTo(127, 0);
  const token = async (word: string) => {
    const span = code.locator("[data-code-token]", { hasText: word }).first();
    await expect(span).toBeVisible();
    return span.evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).fontStyle]);
  };
  expect(await token("const")).toEqual(["rgb(171, 79, 122)", "normal"]);
  expect(await token('"x"')).toEqual(["rgb(58, 132, 63)", "normal"]);
  expect(await token("// hi")).toEqual(["rgb(79, 79, 79)", "italic"]);
  const fill = await painted(code);
  expect(near(fill, "rgb(252, 252, 252)"), fill).toBe(true);
});

for (const style of ["Claude", "ChatGPT"] as const) {
  test(`${style}: a chip-only message shows no empty bubble`, async ({ page }) => {
    const { scene, text } = await box(page, style, 1);
    const log = Array.from({ length: 400 }, (_, i) => `Line ${i} of a long pasted log, with enough words to be long`).join("\n");
    await paste(text, { "text/plain": log });
    await expect(scene.locator("[data-slot=composer-attachment][data-pasted]")).toHaveCount(1);
    const bubbles = scene.locator("[data-variant=bubble]");
    const before = await bubbles.count();
    await text.press("Enter");
    const sent = scene.getByRole("list", { name: "Files sent" }).last();
    await expect(sent.getByRole("listitem", { name: "Line 0 of a long pasted log, with enough words to be long" })).toBeVisible();
    await expect(bubbles).toHaveCount(before);
  });
}

test("prompt box: undo takes back a word at a time", async ({ page }) => {
  const { text } = await box(page, "Claude");
  await page.keyboard.type("one two three");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(text).toHaveText("one two");
});

test("chat box: headings, quotes, no ⌘E, Tab indents code", async ({ page }) => {
  // ChatGPT: `# ` is a heading and `> ` a quote; pasted ones stay so; ⌘E does nothing; Tab in code indents the line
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
  await expect(text.locator("pre")).toHaveText("\tx");
});

test("chat box: ↑ and ↓ recall sent messages", async ({ page }) => {
  // ChatGPT: ↑ in an empty box brings back the last message sent; ↓ goes back to an empty box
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

test("text copied out of the box is a line per block", async ({ page }) => {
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

test("a scene that throws stays in its card", async ({ page }) => {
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

test("chat box: ⤢ appears after one line and resets on send", async ({ page }) => {
  // ChatGPT: ⤢ shows once the text runs past a line, makes the box taller, and the box goes back when sent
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
  await expect(scene.locator("[data-slot=message-composer][data-expanded]")).toHaveCount(0);
});

for (const [style, expected] of [
  ["ChatGPT", ["if a:", "    b", "c"]],
  ["Claude", ["if a:\n    b\nc"]],
] as const) {
  test(`${style}: code from a code editor pastes in its style`, async ({ page }) => {
    // ${style}: code copied from VS Code comes in as ${style === "ChatGPT" ? "plain lines, its indent kept" : "a code block in its language"}
    const { text } = await box(page, style);
    await paste(text, { "vscode-editor-data": '{"mode":"python"}', "text/plain": "if a:\r\n    b\r\nc" });
    await expect(text.locator(":scope > *")).toHaveText([...expected]);
    await expect(text.locator("pre")).toHaveCount(style === "Claude" ? 1 : 0);
  });
}

test("prompt box: with a file, the placeholder names skills", async ({ page }) => {
  // Claude: with a file in the box and the text focused, the placeholder says "Type / for skills"
  const { scene, text } = await box(page, "Claude");
  await expect(text).toHaveAttribute("aria-placeholder", "How can I help you today?");
  await paste(text, { "text/plain": "x".repeat(6000) });
  await expect(scene.locator("[data-slot=composer-attachment]")).toHaveCount(1);
  await expect(text).toHaveAttribute("aria-placeholder", "Type / for skills");
});
