import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { css, listLayout, painted } from "./measured";
import { positioned } from "./position";

async function chatgpt(page: Page) {
  await page.goto("/gallery/#chatgpt");
  // The gallery's first ChatGPT scene is its new chat; the home page shows a conversation.
  const scene = page.getByRole("region", { name: "ChatGPT" }).first();
  const box = scene.getByLabel("Ask ChatGPT");
  await box.click();
  return { scene, box };
}

test("chat box: one line until it needs two; send enables", async ({ page }) => {
  // ChatGPT's box is one line until the text needs two, and its send, off while empty, turns on
  const { scene, box } = await chatgpt(page);
  const composer = scene.locator("[data-slot=message-composer]");
  await expect(scene.getByRole("button", { name: "Start Voice" })).toHaveCount(0);
  await expect(scene.getByRole("button", { name: "Send" })).toBeDisabled();
  expect((await composer.boundingBox())!.height).toBe(52);
  await page.keyboard.type("hi");
  await expect(scene.getByRole("button", { name: "Send" })).toBeEnabled();
  expect((await composer.boundingBox())!.height).toBe(52);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("there");
  await expect.poll(async () => (await composer.boundingBox())!.height).toBe(127);
  // The text keeps the top row through a delete, until the box is empty.
  await page.keyboard.press("Backspace");
  await expect.poll(async () => (await composer.boundingBox())!.height).toBe(127);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await expect.poll(async () => (await composer.boundingBox())!.height).toBe(52);
  await expect(box).toBeFocused();
});

test("chat box: `@` offers tools as pills and apps as chips", async ({ page }) => {
  // ChatGPT's `@` offers tools and apps as wide as the box: a tool becomes a pill, an app a chip
  const { scene, box } = await chatgpt(page);
  await page.keyboard.type("@");
  const menu = page.getByRole("listbox", { name: "Tools and apps" });
  await expect(menu).toBeVisible();
  const composer = (await scene.locator("[data-slot=message-composer]").boundingBox())!;
  expect(Math.round((await positioned(menu)).width)).toBe(Math.round(composer.width));
  // With a query, the results sort under headings.
  await page.keyboard.type("s");
  await expect(menu.getByRole("group", { name: "Plugins" })).toBeVisible();
  await page.keyboard.press("Backspace");
  await page.keyboard.type("web");
  await page.keyboard.press("Enter");
  await expect(box).toHaveText("");
  const pill = scene.getByRole("button", { name: "Remove Web search" });
  await expect(pill).toBeVisible();
  // A tool alone isn't a message, and Backspace in the empty box takes it off.
  await expect(scene.getByRole("button", { name: "Send" })).toBeDisabled();
  await page.keyboard.press("Backspace");
  await expect(pill).toHaveCount(0);

  await page.keyboard.type("ab @spre");
  await page.keyboard.press("Tab");
  const chip = box.locator("[data-node=mention][data-kind=app]");
  await expect(chip).toHaveText("Spreadsheets");
  await expect(chip).toHaveAttribute("contenteditable", "false");
  // The caret steps over the chip, and one Backspace deletes it whole.
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(chip).toHaveCount(0);
  await expect(box).toHaveText("ab ");
});

test("chat box: `/` commands, plain `:`, Shift+Enter in lists", async ({ page }) => {
  // ChatGPT's `/` lists commands anywhere a word starts; `:` is just text; Shift+Enter continues a list
  const { box } = await chatgpt(page);
  await page.keyboard.type("hi /stu");
  const menu = page.getByRole("listbox", { name: "Slash commands" });
  await expect(menu.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Study" })).toBeVisible();
  await expect(box).toHaveText("hi ");
  await page.keyboard.type(":smile");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("- one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(box.locator("ul li")).toHaveText(["one", "two"]);
});

test("chat box: `+` opens tools and keeps the caret", async ({ page }) => {
  // ChatGPT's `+` opens the same tools as wide as the box, and the text keeps the caret after a pick
  const { scene, box } = await chatgpt(page);
  await scene.getByRole("button", { name: "Add files and more" }).click();
  const menu = page.getByRole("menu");
  const composer = (await scene.locator("[data-slot=message-composer]").boundingBox())!;
  // The menu scales in: its box once it has settled.
  expect(Math.round((await positioned(menu)).width)).toBe(Math.round(composer.width));
  await menu.getByRole("menuitem", { name: /Web search/ }).click();
  await expect(scene.getByRole("button", { name: "Remove Web search" })).toBeVisible();
  await expect(box).toBeFocused();
});

test("chat box: the model button opens an effort slider", async ({ page }) => {
  // ChatGPT's model button opens an effort slider under the box; the name above it swaps in the models
  const { scene, box } = await chatgpt(page);
  const button = scene.getByRole("button", { name: "Select ChatGPT model" });
  await expect(button).toHaveText("Medium");
  // Its name and keys show under it (Base UI's tooltips are visual; the button keeps its own name).
  await button.hover();
  await expect(page.getByText("⌃⇧M")).toBeVisible();
  await button.click();
  await expect(button).toHaveText("Thinking effort");
  const panel = page.getByRole("dialog", { name: "Thinking effort" });
  const slider = panel.getByRole("slider", { name: "Thinking effort" });
  await expect(slider).toHaveAttribute("aria-valuetext", "Medium, 2 of 3");
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuetext", "High, 3 of 3");
  // Its right edge is the button's, and it touches the box: under it, or over it where there's no room.
  const p = await positioned(panel);
  const [b, c] = await Promise.all([button.boundingBox(), scene.locator("[data-slot=message-composer]").boundingBox()]);
  expect(Math.round(p!.x + p!.width)).toBe(Math.round(b!.x + b!.width));
  expect([Math.round(c!.y + c!.height), Math.round(c!.y - p!.height)]).toContain(Math.round(p!.y));

  await panel.getByRole("button", { name: "Select model" }).click();
  await expect(panel.getByRole("radio", { name: "GPT-6.2" })).toBeFocused();
  await panel.getByRole("radio", { name: "GPT-6", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(button).toHaveText("High");
  await expect(box).toBeFocused();
});

test("chat box: `/` Model opens its efforts in place", async ({ page }) => {
  // ChatGPT's `/` Model opens its efforts in the list's place, as the app does: Tab, Enter or a click, not →; Escape closes the menu
  const { scene, box } = await chatgpt(page);
  await page.keyboard.type("/");
  const commands = page.getByRole("listbox", { name: "Slash commands" });
  const model = commands.getByRole("option", { name: /^Model/ });
  await expect(model).toHaveAttribute("aria-haspopup", "listbox");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(box).toHaveAttribute("aria-activedescendant", (await model.getAttribute("id"))!);
  await page.keyboard.press("ArrowRight");
  await expect(commands).toBeVisible();
  await page.keyboard.press("Tab");
  // Focus stays in the text, its active option now the submenu's first.
  const efforts = page.getByRole("listbox", { name: "Model" });
  const instant = efforts.getByRole("option", { name: /^Instant/ });
  await expect(efforts.getByRole("option")).toHaveCount(3);
  await expect(box).toHaveAttribute("aria-activedescendant", (await instant.getAttribute("id"))!);
  await expect(efforts.getByRole("option", { name: /^Medium.*current/ })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(efforts).toHaveCount(0);
  await expect(box).toHaveText("");
  await expect(scene.getByRole("button", { name: "Select ChatGPT model" })).toHaveText("High");

  await page.keyboard.type("/mod");
  await page.keyboard.press("Enter");
  await expect(efforts).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(box).toHaveText("/mod");
});
test("chat box: a long menu fades 16px at each end", async ({ page }) => {
  await chatgpt(page);
  await page.keyboard.type("/");
  const list = page.locator("[data-slot=autocomplete-list]");
  await expect(list.getByRole("option").first()).toBeVisible();
  await list.evaluate((el) => {
    el.style.maxHeight = "120px"; // shorter than its rows
  });
  await expect.poll(() => list.evaluate((el) => getComputedStyle(el).maskImage)).toMatch(/rgb\(0, 0, 0\) 0px, .*rgb\(0, 0, 0\) calc\(100% - 16px\)/);
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect.poll(() => list.evaluate((el) => getComputedStyle(el).maskImage)).toMatch(/rgb\(0, 0, 0\) 16px, rgb\(0, 0, 0\) 100%/);
});

/*
 * Measured on chatgpt.com, kept here so a change to a token or to the content styles under them
 * fails a test rather than drifts: the box's text and its corners (352ff413, measured again in
 * 1b6af02e), where it starts to scroll (440dbf73), and its lists and to-dos (styles/chatgpt.css).
 */
test("chat box, as measured: text size, corners and cap", async ({ page }) => {
  // ChatGPT, as measured: the box's 16/26px text, 26px corners however tall, 8px in, scrolling past a quarter of the window in whole lines
  const { scene, box } = await chatgpt(page);
  const composer = scene.locator("[data-slot=message-composer]");
  expect(await css(box, ["font-family", "font-size", "line-height", "max-height"])).toEqual({
    "font-family": expect.stringMatching(/^ui-sans-serif, /),
    "font-size": "16px",
    "line-height": "26px",
    // 25dvh of 720 is 180px, down to whole 26px lines.
    "max-height": "156px",
  });
  expect(await css(composer, ["border-radius", "padding"])).toEqual({ "border-radius": "26px", padding: "8px" });
  await page.keyboard.type("one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(composer).toHaveCSS("border-radius", "26px");
});

test("chat box, as measured: stacked text clears ⤢", async ({ page }) => {
  // ChatGPT, as measured: stacked, the text scrolls to 18px from the box's edge and ends 58px from it, clear of ⤢ in its corner
  const { scene, box } = await chatgpt(page);
  const composer = scene.locator("[data-slot=message-composer]");
  await page.keyboard.type("```");
  await page.keyboard.press("Enter");
  await page.keyboard.type("const n = Math.max(1, 2);");
  const expand = composer.locator("[data-slot=message-composer-expand]");
  await expect(expand).toBeVisible();
  const outer = (await composer.boundingBox())!;
  const text = (await box.boundingBox())!;
  const code = (await box.locator("pre").boundingBox())!;
  const corner = (await expand.boundingBox())!;
  // The scroller, and its scrollbar, reach 18px from the edge; the text in it stops 40px sooner.
  expect(Math.round(outer.x + outer.width - (text.x + text.width))).toBe(18);
  expect(Math.round(outer.x + outer.width - (code.x + code.width))).toBe(58);
  expect(code.x + code.width).toBeLessThanOrEqual(corner.x);
  // ⤢ is 32px, 10px in from the top and the right, as ChatGPT's.
  expect([corner.width, Math.round(corner.y - outer.y), Math.round(outer.x + outer.width - (corner.x + corner.width))]).toEqual([32, 10, 10]);
  // A second line adds 18px, under the first line's 20, as ChatGPT's: a 52px block in a 127px box.
  await expect.poll(async () => (await box.locator("pre").boundingBox())!.height).toBe(36);
  // Enter sends, in code too; Shift+Enter is the new line.
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("n;");
  await expect.poll(async () => (await box.locator("pre").boundingBox())!.height).toBe(52);
  await expect.poll(async () => (await composer.boundingBox())!.height).toBe(127);
});

test("chat box, as measured: the text's cap is window/4", async ({ page }) => {
  // ChatGPT, as measured: the text's cap is a quarter of the window in whole lines, 182px at 807px tall
  await page.setViewportSize({ width: 1280, height: 807 });
  const { box } = await chatgpt(page);
  await expect(box).toHaveCSS("max-height", "182px");
});

test("chat box, as measured: list levels and to-do boxes", async ({ page }) => {
  // ChatGPT, as measured: each list level 32px in, a disc or a number at every level; a to-do's 13px box 0.25em in, 8px before its text, left as it is when done
  await page.goto("/gallery/#chatgpt");
  const nested = await listLayout(page.getByLabel("ChatGPT nested lists"));
  expect(nested.items.map(({ text, x }) => `${text} ${x}`)).toEqual([
    "Bullets 32",
    "a level in 64",
    "and another 96",
    "Numbers 32",
    "a level in 64",
    "and another 96",
    "A to-do, done 25",
    "One still to do 25",
  ]);
  const todo = { x: 4, size: "13x13", radius: "2px", gap: 8 };
  expect(nested.todos).toEqual([
    { ...todo, done: "none 1" },
    { ...todo, done: "none 1" },
  ]);
  // Flat lists are drawn as nested ones are, to the pixel.
  expect(await listLayout(page.getByLabel("ChatGPT flat lists"))).toEqual(nested);
  const lists = page.getByLabel("ChatGPT nested lists").locator(":is(ul, ol)");
  expect(await lists.evaluateAll((els) => els.map((el) => getComputedStyle(el).listStyleType))).toEqual([
    "disc",
    "disc",
    "disc",
    "decimal",
    "decimal",
    "decimal",
  ]);
  const number = page.getByLabel("ChatGPT nested lists").locator("ol > li").first();
  expect(await css(number, ["font-variant-numeric"], "::marker")).toEqual({ "font-variant-numeric": "tabular-nums" });
});

test("conversation: a reply's inline code is a gray chip, with no border", async ({ page }) => {
  // ChatGPT draws a reply's inline code on #ececec, 6px round, without a border; its replies are
  // drawn, not edited, and their code marks still get the look's classes
  await page.goto("/gallery/#chatgpt");
  const conversation = page.getByRole("region", { name: "ChatGPT" }).nth(1);
  const code = conversation.locator("[data-slot=message] code", { hasText: "git branch -m new-name" });
  const look = await css(code, ["border-top-width", "border-top-left-radius", "font-family"]);
  expect(look).toMatchObject({ "border-top-width": "0px", "border-top-left-radius": "6px" });
  expect(look["font-family"]).toMatch(/mono/i);
  expect(await painted(code)).toBe("rgb(236, 236, 236)");
});
