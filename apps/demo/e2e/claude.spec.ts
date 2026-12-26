import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { css, listLayout, near, painted } from "./measured";
import { positioned } from "./position";

/** Claude's new-chat page, its box focused. */
async function claudeBox(page: Page) {
  await page.goto("/gallery/#claude");
  // The gallery's first Claude scene is its new chat; the home page shows a conversation.
  const scene = page.getByRole("region", { name: "Claude" }).first();
  const box = scene.getByLabel("How can I help you today?");
  await box.click();
  return { scene, box };
}

test("prompt box: / inserts a skill chip; Backspace selects it", async ({ page }) => {
  // Claude: / lists commands and skills; a skill goes in as one chip, which Backspace selects, then deletes
  const { box } = await claudeBox(page);
  await page.keyboard.type("/");
  const list = page.getByRole("listbox", { name: "Commands and skills" });
  await expect(list.getByRole("option").first()).toContainText("Add files");
  await expect(list.locator("[data-slot=autocomplete-group-label]")).toHaveCount(0);
  await expect(box.locator(".autocomplete-placeholder")).toHaveText("Type to filter");
  await expect(page.getByText("Attach files from your computer")).toBeVisible(); // the side note on the keys' row
  await page.keyboard.type("pd");
  await expect(list.getByRole("option")).toHaveText([/^pdf/]);
  await page.keyboard.press("Enter");
  const chip = box.locator("[data-node=mention][data-kind='skill']");
  await expect(chip).toHaveText("/pdf");
  await expect(chip).toHaveAttribute("contenteditable", "false");
  await page.keyboard.press("Backspace"); // the space after it
  await page.keyboard.press("Backspace");
  await expect(chip).toHaveAttribute("data-selected", "");
  await page.keyboard.press("Backspace");
  await expect(chip).toHaveCount(0);
});

test("prompt box: @ inserts an artifact chip", async ({ page }) => {
  // Claude: @ refers to an artifact, listed under its heading over the caret, and inserts a chip
  const { box } = await claudeBox(page);
  await page.keyboard.type("see @");
  const list = page.getByRole("listbox", { name: "Mention suggestions" });
  await expect(list.getByRole("group", { name: "Artifacts" })).toBeVisible();
  await expect(list.getByRole("option").first()).toHaveAttribute("data-highlighted", "");
  // As measured in Claude: its left edge on the `@`'s, its bottom a pixel over the line.
  const at = await box.evaluate((el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
      const i = t.data.indexOf("@");
      if (i < 0) continue;
      const range = document.createRange();
      range.setStart(t, i);
      range.setEnd(t, i + 1);
      return range.getBoundingClientRect();
    }
    return null;
  });
  const card = await positioned(list.locator("xpath=.."));
  expect(Math.abs(card.x - at!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(card.y + card.height - (at!.y - 1))).toBeLessThanOrEqual(1);
  await page.keyboard.press("ArrowDown");
  await expect(list.getByRole("option", { name: "Winter mood board" })).toHaveAttribute("data-highlighted", "");
  await page.keyboard.press("Enter");
  await expect(box.locator("[data-node=mention][data-kind='page']")).toHaveText("Winter mood board");
  await page.keyboard.type("x");
  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
});

test("prompt box: voice mode, Dictate and list Enter", async ({ page }) => {
  // Claude: an empty box has voice mode where send goes, and keeps it beside Dictate once typed in; Shift+Enter in a list adds an item, and on an empty one leaves the list
  const { scene, box } = await claudeBox(page);
  await expect(scene.getByRole("button", { name: "Send" })).toBeHidden();
  await expect(scene.getByRole("button", { name: "Use voice mode" })).toBeVisible();
  await page.keyboard.type("- one");
  await expect(scene.getByRole("button", { name: "Send" })).toBeVisible();
  await expect(scene.getByRole("button", { name: "Use voice mode" })).toBeVisible();
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(box.locator("ul > li")).toHaveText(["one", "two"]);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("after");
  await expect(box.locator("ul > li")).toHaveCount(2);
  await expect(box.locator(":scope > p")).toHaveText("after");
});

test("prompt box: + menu keys highlight blue, pointer gray", async ({ page }) => {
  const { scene } = await claudeBox(page);
  await scene.getByRole("button", { name: "Add files, connectors, and more" }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitemcheckbox", { name: "Research" })).toBeVisible();
  const upload = menu.getByRole("menuitem", { name: /Upload or add files/ });
  await expect(upload).toBeVisible();
  await upload.hover({ position: { x: 40, y: 8 } });
  await upload.hover({ position: { x: 60, y: 12 } });
  // black at 10%, or white at 15% in dark, however the browser writes it
  await expect(upload).toHaveCSS("background-color", /^(rgba\(0, 0, 0, 0\.1\)|oklab\(0 0 0 \/ 0\.1\)|rgba\(255, 255, 255, 0\.15\)|oklab\(1 0 0 \/ 0\.15\))$/);
  await page.keyboard.press("ArrowDown");
  const next = menu.getByRole("menuitem", { name: /Add from Google Drive/ });
  // Claude's blue, rgb(36, 118, 214), drawn as the look's --primary, which is within a few points of it
  await expect.poll(() => painted(next).then((fill) => near(fill, "rgb(36, 118, 214)", 10))).toBe(true);
});

test("prompt box: the model picker sets model and effort", async ({ page }) => {
  const { scene } = await claudeBox(page);
  await scene.getByRole("button", { name: "Model: Opus 5.5 High" }).click();
  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitemradio", { name: /Opus 5\.5/ })).toHaveAttribute("aria-checked", "true");
  // From the keys: the submenu opens on ArrowRight with its first choice highlighted.
  await menu.getByRole("menuitem", { name: /Effort/ }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("menuitemradio", { name: /Medium/ })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(scene.getByRole("button", { name: "Model: Opus 5.5 Medium" })).toBeVisible();
});

test("prompt box: + has a tooltip; permissions check a mode", async ({ page }) => {
  const { scene } = await claudeBox(page);
  await scene.getByRole("button", { name: "Add files, connectors, and more" }).hover();
  await expect(page.locator("[data-side]").getByText("Add files, connectors, and more")).toBeVisible();
  await scene.getByRole("button", { name: "Permission mode: Auto" }).click();
  await expect(page.getByRole("menuitemradio", { name: /Auto/ })).toHaveAttribute("aria-checked", "true");
});

test("prompt box: under 480px the permission mode is an icon", async ({ page }) => {
  const { scene, box } = await claudeBox(page);
  const mode = scene.getByRole("button", { name: "Permission mode: Auto" });
  await expect(mode.getByText("Auto")).toBeVisible();
  // The box's column, as a window too narrow for it would leave it.
  await box.evaluate((el) => {
    (el.closest("[class*='@container/claude-box']") as HTMLElement).style.width = "470px";
  });
  await expect(mode.getByText("Auto")).toBeHidden();
  await expect(mode.locator("svg")).toBeVisible();
  await expect(mode).toHaveCSS("width", "30px");
});

test("prompt box: a long menu fades 28px at each end", { tag: "@landing" }, async ({ page }) => {
  await claudeBox(page);
  await page.keyboard.type("/");
  const list = page.locator("[data-slot=autocomplete-list]");
  await expect(list.getByRole("option").first()).toBeVisible();
  await list.evaluate((el) => {
    el.style.maxHeight = "120px"; // shorter than its rows
  });
  await expect.poll(() => list.evaluate((el) => getComputedStyle(el).maskImage)).toMatch(/rgb\(0, 0, 0\) 0px, .*rgb\(0, 0, 0\) calc\(100% - 28px\)/);
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect.poll(() => list.evaluate((el) => getComputedStyle(el).maskImage)).toMatch(/rgb\(0, 0, 0\) 28px, rgb\(0, 0, 0\) 100%/);
});

test.describe("motion", () => {
  test.use({ reducedMotion: "no-preference" });

  test("prompt box: focus deepens the shadow; + opens at once", async ({ page }) => {
    // Claude: the box's shadow deepens over 200ms as it takes focus; the + menu opens at once
    const { scene } = await claudeBox(page);
    const composer = scene.locator("[data-slot=message-composer]");
    await expect(composer).toHaveCSS("transition-duration", "0.2s");
    await scene.getByRole("button", { name: "Add files, connectors, and more" }).click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await expect(menu).toHaveCSS("transition-duration", "0s");
  });
});

/*
 * Measured on claude.ai, kept here so a change to a token or to the content styles under them fails
 * a test rather than drifts: the box's text and corners (352ff413, measured again in 1b6af02e and
 * 077e365d, the home box 656px wide), where it scrolls (a cap that scales with the window, measured in rescore 4), and its lists and to-dos
 * (styles/claude.css).
 */
test("prompt box, as measured: font, width, corners, growth", async ({ page }) => {
  // Claude, as measured: the box's 15/21px Figtree, 656px wide, 14px corners, 8px in and the text 8px more; it grows to its cap, then scrolls
  const { scene, box } = await claudeBox(page);
  const composer = scene.locator("[data-slot=message-composer]");
  expect(await css(box, ["font-family", "font-size", "line-height", "padding-left", "padding-right"])).toEqual({
    "font-family": expect.stringMatching(/^Figtree, /),
    "font-size": "15px",
    "line-height": "21px",
    "padding-left": "8px",
    "padding-right": "8px",
  });
  expect(await css(composer, ["border-radius", "padding"])).toEqual({ "border-radius": "14px", padding: "8px" });
  expect((await composer.boundingBox())!.width).toBe(656);
  for (let i = 0; i < 25; i++) {
    await page.keyboard.type(`line ${i}`);
    await page.keyboard.press("Shift+Enter");
  }
  // At 1280 by 720, the text's cap is 68vh - 14rem, and 1rem of bleed: 281.6px.
  await expect.poll(async () => (await composer.boundingBox())!.height).toBeCloseTo(331.6, 0);
  expect(await box.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
});

test("prompt box, as measured: the text's cap scales", async ({ page }) => {
  // Claude, as measured: the text's cap scales with the window, as Claude's, to 24rem and 1rem of bleed
  for (const [height, cap] of [
    [645, 230.6],
    [1000, 400],
  ] as const) {
    await page.setViewportSize({ width: 1280, height });
    const { box } = await claudeBox(page);
    expect(await box.evaluate((el) => Number.parseFloat(getComputedStyle(el).maxHeight))).toBeCloseTo(cap, 1);
  }
});

/** Claude's conversation, its reply box focused: the gallery's second Claude scene. */
async function claudeReply(page: Page) {
  await page.goto("/gallery/#claude");
  const scene = page.getByRole("region", { name: "Claude" }).nth(1);
  const box = scene.getByLabel("Reply");
  await box.scrollIntoViewIfNeeded();
  await box.click();
  return { scene, box };
}

test("prompt box, as measured: the reply box stops at 7 lines", async ({ page }) => {
  // Claude, as measured: the reply box under a conversation stops at seven lines and 1.75rem: 175px of text, 183px from the box's edge, in a 227px box
  const { scene, box } = await claudeReply(page);
  const composer = scene.locator("[data-slot=message-composer]");
  expect(await box.evaluate((el) => Number.parseFloat(getComputedStyle(el).maxHeight))).toBeCloseTo(175, 1);
  for (let i = 0; i < 12; i++) {
    await page.keyboard.type(`line ${i}`);
    await page.keyboard.press("Shift+Enter");
  }
  await expect.poll(async () => (await box.boundingBox())!.height).toBeCloseTo(175, 0);
  const [outer, text] = [(await composer.boundingBox())!, (await box.boundingBox())!];
  expect(text.y + text.height - outer.y).toBeCloseTo(183, 0);
  expect(outer.height).toBeCloseTo(227, 0);
});

test("prompt box, as measured: ``` and space start code", async ({ page }) => {
  // Claude, as measured: ``` and a space start code 16px below the text's top and 8px from the box's right, with an empty line after it
  const { scene, box } = await claudeReply(page);
  const composer = scene.locator("[data-slot=message-composer]");
  await page.keyboard.type("``` // sum it");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("const n = Math.max(1, 2);");
  await expect(box.locator(":scope > *")).toHaveCount(2);
  await expect(box.locator(":scope > p")).toHaveText("");
  const [outer, code] = [(await composer.boundingBox())!, (await box.locator("pre").boundingBox())!];
  expect(code.y - outer.y).toBeCloseTo(27.5, 0);
  // 16px in from the box's left, and 8px from its right, past the text's own padding.
  expect([Math.round(code.x - outer.x), Math.round(outer.x + outer.width - (code.x + code.width))]).toEqual([16, 8]);
  expect(outer.height).toBeCloseTo(170, 0);
});

test("prompt box, as measured: reply box text insets", async ({ page }) => {
  // Claude, as measured: the reply box's text starts 44px in on its row, and 16px in and 11.5px down once it has a row of its own, in a 101px box
  const { scene, box } = await claudeReply(page);
  const composer = scene.locator("[data-slot=message-composer]");
  await page.keyboard.type("one");
  const line = box.locator("p").first();
  const at = async () => {
    const [outer, text] = [(await composer.boundingBox())!, (await line.boundingBox())!];
    return { left: text.x - outer.x, top: text.y - outer.y, height: outer.height };
  };
  expect((await at()).left).toBeCloseTo(44, 0);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(composer).toHaveAttribute("data-multiline");
  const stacked = await at();
  expect(stacked.left).toBeCloseTo(16, 0);
  expect(stacked.top).toBeCloseTo(11.5, 0);
  expect(stacked.height).toBeCloseTo(101, 0);
});

test("prompt box: a sent message scrolls into view", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "Claude", exact: true }).click();
  const scene = page.getByRole("region", { name: "Claude" });
  await scene.getByLabel("Reply").click();
  await page.keyboard.type("Where do I start?");
  await page.keyboard.press("Enter");
  await expect(scene.locator("[data-variant=bubble]", { hasText: "Where do I start?" })).toBeInViewport();
});

test("prompt box, as measured: list levels and to-do boxes", async ({ page }) => {
  // Claude, as measured: each list level 2.5em in, items 0.25em apart; a to-do's 13px box 0.625em in, 0.5em before its text, struck through when done
  await page.goto("/gallery/#claude");
  const nested = await listLayout(page.getByLabel("Claude nested lists"));
  // 15px text on 21px lines: levels 37.5px apart, a line every 21 + 3.75px.
  expect(nested.items.map(({ text, x }) => `${text} ${x}`)).toEqual([
    "Bullets 37.5",
    "a level in 75",
    "and another 112.5",
    "Numbers 37.5",
    "a level in 75",
    "and another 112.5",
    // 0.625em + 13px + 0.5em: 2em, to the 0.125px.
    "A to-do, done 29.88",
    "One still to do 29.88",
  ]);
  const ys = nested.items.map(({ y }) => y);
  expect(ys.slice(1).map((y, i) => Math.round((y - ys[i]!) * 100) / 100)).toEqual(Array(ys.length - 1).fill(24.75));
  const todo = { x: 9.38, size: "13x13", radius: "2px", gap: 7.5 };
  expect(nested.todos).toEqual([
    { ...todo, done: "line-through 1" },
    { ...todo, done: "none 1" },
  ]);
  // Flat lists are drawn as nested ones are, a flat to-do's text too.
  const flat = await listLayout(page.getByLabel("Claude flat lists"));
  expect(flat.items.map(({ y }) => y)).toEqual(ys);
  expect(flat.items.map(({ x }) => x)).toEqual(nested.items.map(({ x }) => x));
  expect(flat.todos.map(({ gap, ...t }) => t)).toEqual(nested.todos.map(({ gap, ...t }) => t));

  // Bullets a disc, a circle, then a square from there on; numbers 1., a., then i. from there on.
  const { box } = await claudeBox(page);
  const markers = async (start: string) => {
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press("Backspace");
    await page.keyboard.type(`${start}one`);
    for (const line of ["two", "three", "four"]) {
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.press("Tab");
      await page.keyboard.type(line);
    }
    await expect(box.locator("li")).toHaveCount(4);
    return box.locator(":is(ul, ol)").evaluateAll((els) => els.map((el) => getComputedStyle(el).listStyleType));
  };
  expect(await markers("- ")).toEqual(["disc", "circle", "square", "square"]);
  expect(await markers("1. ")).toEqual(["decimal", "lower-alpha", "lower-roman", "lower-roman"]);
});
