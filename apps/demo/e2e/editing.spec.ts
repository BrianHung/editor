import { expect, test } from "./test";
import { positioned } from "./position";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
});

/** Show a style's scene: the styles page shows one at a time, under its tab. */
async function openStyle(page: import("@playwright/test").Page, name: string) {
  await page.getByRole("tab", { name, exact: true }).click();
  return page.getByRole("region", { name });
}

/** Put the cursor on the page's last line, which the demo leaves empty. */
async function atEnd(page: import("@playwright/test").Page) {
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  return text;
}

test("Markdown as you type, in a real browser", { tag: "@landing" }, async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("## Steps");
  await page.keyboard.press("Enter");
  await page.keyboard.type("- one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two **bold** and `code`");
  await expect(text.locator("h2")).toHaveText("Steps");
  await expect(text.locator(':scope > [data-list-kind="bullet"]')).toHaveText(["one", "two bold and code"]);
  await expect(text.locator("strong")).toHaveText("bold");
  await expect(text.locator("[data-list-kind] code")).toHaveText("code");
});

test("one-shot Markdown converts and undoes cleanly", { tag: "@landing" }, async ({ page }) => {
  // Markdown that arrives in one go (an autocorrected word, an IME commit) converts, and undo and redo walk it back and forth cleanly
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const text = await atEnd(page);
  const before = await text.textContent();
  const blocks = await text.locator(":scope > *").count();
  // As the browser inserts an autocorrected word: one input event for all of it.
  const insert = (chunk: string) => page.evaluate((t) => document.execCommand("insertText", false, t), chunk);
  await page.keyboard.type("make ");
  await insert("**this bold**");
  await page.keyboard.type(" see ");
  await insert("www.example.com ");
  await page.keyboard.press("Enter");
  // The block forms at the third backtick, so what follows is the code's own first line, with no indent.
  await insert("```");
  await page.keyboard.type("let a = 1");
  await expect(text.locator("strong")).toHaveText("this bold");
  await expect(text.getByRole("link", { name: "www.example.com" })).toHaveAttribute("href", "https://www.example.com");
  await expect(text.locator("pre code").last()).toHaveText("let a = 1");
  for (const keys of ["ControlOrMeta+z", "ControlOrMeta+Shift+z", "ControlOrMeta+z"]) for (let i = 0; i < 20; i++) await page.keyboard.press(keys);
  expect(errors).toEqual([]);
  await expect(text).toHaveText(before ?? "");
  await expect(text.locator(":scope > *")).toHaveCount(blocks);
  await expect(text.locator("strong", { hasText: "this bold" })).toHaveCount(0);
});

test("a storm of scripted edits keeps the page and history", async ({ page }) => {
  // a storm of scripted edits, as autofill and extensions make them, keeps the page whole, and its history walks it all back and forth
  // Hundreds of undo steps each way, a key press apiece.
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const text = await atEnd(page);
  const before = await text.textContent();
  // Seeded, so a failure replays: text, Enter, deletes, and the browser's own undo and redo, a task or two apart, at carets anywhere.
  const stormed = await text.evaluate(async (editor) => {
    for (const start of [7, 29, 13]) {
      let seed = start;
      const random = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
      const pick = <T>(items: T[]) => items[Math.floor(random() * items.length)] as T;
      const edits = [
        () => document.execCommand("insertText", false, pick(["a", "bc", " ", "**x** ", "- ", "> "])),
        () => document.execCommand("insertParagraph"),
        () => document.execCommand("delete"),
        () => document.execCommand("forwardDelete"),
        () => document.execCommand("undo"),
        () => document.execCommand("redo"),
      ];
      for (let i = 0; i < 300; i++) {
        if (random() < 0.1) {
          const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
          const texts: Text[] = [];
          while (walker.nextNode()) texts.push(walker.currentNode as Text);
          const node = pick(texts);
          if (node) getSelection()?.collapse(node, Math.floor(random() * (node.length + 1)));
        }
        pick(edits)();
        await new Promise((resolve) => setTimeout(resolve, Math.floor(random() * 3)));
      }
    }
    return editor.textContent;
  });
  expect(errors).toEqual([]);
  // Every edit went through the editor's history: undoing it all is the page as it was, and redoing it
  // the storm's. Each ⌘Z steps one group, and how many there are depends on the browser: WebKit takes a
  // scripted edit from its cancelable beforeinput, so its own undo stack stays empty and the storm's
  // scripted undos do nothing there, leaving more groups. So step until the page is back, within the
  // history's depth (the Notion scene's 1000, as each edit but typing is its own step there).
  const step = async (keys: string, until: string | null) => {
    for (let i = 0; i < 1000 && (await text.textContent()) !== until; i++) await page.keyboard.press(keys);
    return text.textContent();
  };
  expect(await step("ControlOrMeta+z", before)).toBe(before);
  expect(await step("ControlOrMeta+Shift+z", stormed)).toBe(stormed);
  expect(errors).toEqual([]);
});

test("to-dos continue, end and tick", { tag: "@landing" }, async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("[] first");
  await page.keyboard.press("Enter");
  await page.keyboard.type("second");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  // After the scene's own two to-dos.
  const todos = text.locator('[data-list-kind="task"]');
  await expect(todos).toHaveCount(4);
  await expect(text.locator("p").last()).toHaveText("after");
  const box = todos.nth(3).locator("[data-slot=checklist-box]");
  await box.click();
  await expect(todos.nth(3)).toHaveAttribute("data-list-checked");
  // The text keeps its focus, and every press counts, however quick.
  await expect(text).toBeFocused();
  await box.dblclick();
  await expect(todos.nth(3)).toHaveAttribute("data-list-checked");
  await box.click();
  await expect(todos.nth(3)).not.toHaveAttribute("data-list-checked");
});

test("typing a list: start, nest, step out, outdent", { tag: "@landing" }, async ({ page }) => {
  // a list as you type: `- ` starts it, Tab nests, Enter on an empty item steps out, Shift+Tab outdents and stops at the top
  const text = await atEnd(page);
  const bullets = text.locator(':scope > [data-list-kind="bullet"]');
  const under = (item: import("@playwright/test").Locator) => item.locator(':scope > .list-content > [data-list-kind="bullet"]');
  await page.keyboard.type("- one");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("two");
  await expect(bullets).toHaveCount(1);
  await expect(under(bullets.first())).toHaveText(["two"]);

  // An empty item's Enter takes it out a level, as Shift+Tab would.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("three");
  await expect(bullets).toHaveText(["onetwo", "three"]);
  await page.keyboard.press("Tab");
  await expect(under(bullets.first())).toHaveText(["two", "three"]);
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(bullets).toHaveText(["onetwo", "three"]);

  // On screen: each item's marker sits before its text, and a nested item moves both in by one step.
  const line = async (item: import("@playwright/test").Locator) => {
    const marker = (await item.locator(":scope > .list-marker").boundingBox())!;
    const words = (await item.locator(":scope > .list-content > p").boundingBox())!;
    return { marker: marker.x, text: words.x, top: words.y };
  };
  const one = await line(bullets.first());
  const two = await line(under(bullets.first()).first());
  const three = await line(bullets.nth(1));
  expect(one.marker).toBeLessThan(one.text);
  expect(two.text - one.text).toBeGreaterThan(0);
  expect(two.marker - one.marker).toBeCloseTo(two.text - one.text, 0);
  expect(three.text).toBeCloseTo(one.text, 0);
  expect(two.top).toBeGreaterThan(one.top);
  for (const item of [bullets.first(), under(bullets.first()).first()]) {
    const glyph = await item.locator(":scope > .list-marker").evaluate((el) => getComputedStyle(el, "::before").content);
    expect(glyph).not.toBe("none");
  }

  // Enter on the empty top-level item ends the list.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  await expect(text.locator(":scope > p").last()).toHaveText("after");
  await expect(bullets).toHaveCount(2);
});

test("Tab never leaves the page", async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("before");
  await page.keyboard.press("Tab");
  await page.keyboard.type(" after");
  await expect(text).toBeFocused();
  await expect(text.locator("p").last()).toHaveText("before after");
});

test("the toolbar floats over the selection and toggles bold", { tag: "@landing" }, async ({ page }) => {
  const text = await atEnd(page);
  await page.keyboard.type("make this bold");
  // Selecting in the same frame as the last keystroke outruns any person; wait for the text.
  await expect(text.locator("p").last()).toHaveText("make this bold");
  const bold = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: "Bold" });
  await expect(bold).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await expect(bold).toHaveAttribute("aria-pressed", "false");
  await bold.click();
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await expect(text.locator("strong")).toHaveText("bold");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(text.locator("strong")).toHaveCount(0);

  // Partly bold is not bold: the button is off, and ⌘B bolds all of it, as Google Docs and Notion do.
  await bold.click();
  for (let i = 0; i < 2; i++) await page.keyboard.press("Shift+ArrowLeft");
  await expect(bold).toHaveAttribute("aria-pressed", "false");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(text.locator("strong")).toHaveText("s bold");
  await expect(bold).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("ControlOrMeta+b");
  await expect(text.locator("strong")).toHaveCount(0);

  // From the keyboard: Alt+F10 goes into the toolbar, the arrows along it, Escape back to the text.
  const toolbar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar", { name: "Formatting" });
  await page.keyboard.press("Alt+F10");
  const turnInto = toolbar.getByRole("button", { name: /^Turn into/ });
  await expect(turnInto).toBeFocused();
  await expect(toolbar.getByRole("group", { name: "Text style" })).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(toolbar.getByRole("button", { name: "Color" })).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: "Heading 2", exact: true }).click();
  await expect(text.locator("h2")).toHaveText("make this bold");
  await expect(text).toBeFocused();
  await expect(turnInto).toHaveAccessibleName("Turn into: Heading 2");
  await page.keyboard.press("Alt+F10");
  await expect(turnInto).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await expect(toolbar).toBeVisible();
});

test("a toolbar menu returns focus to the text", async ({ page }) => {
  // a toolbar menu gives focus back to the text after a pick and on Escape, however it was opened
  await page.goto("/gallery/#notion");
  const text = page.getByLabel("Notion page editor", { exact: true });
  const line = text.locator(":scope > p").first();
  await line.dblclick({ position: { x: 8, y: 8 } }); // "Type"
  const turnInto = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: /^Turn into/ });
  const heading = page.getByRole("menuitemradio", { name: "Heading 3", exact: true });

  // Opened by the pointer: Escape, and a pick, go back to the text with the selection as it was.
  await turnInto.click();
  await expect(heading).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await turnInto.click();
  await heading.click();
  await expect(text).toBeFocused();
  await expect(text.locator("h3")).toHaveText(/^Type/);
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("Type");

  // Opened by the keys: Escape goes back to the text too, as in Notion, and so does a pick.
  await page.keyboard.press("Alt+F10");
  await expect(turnInto).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heading).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();
  await page.keyboard.press("Alt+F10");
  await page.keyboard.press("Enter");
  await page.getByRole("menuitemradio", { name: "Text", exact: true }).press("Enter");
  await expect(text).toBeFocused();
  await expect(line).toHaveText(/^Type/);
});

test("a toolbar's menu walks by keys; Tab goes on after the text", async ({ page }) => {
  // the arrows, Home and End stay in a menu the toolbar opened; Tab out of a floating toolbar goes back to the text
  await page.goto("/gallery/#notion");
  const text = page.getByLabel("Notion page editor", { exact: true });
  await text
    .locator(":scope > p")
    .first()
    .dblclick({ position: { x: 8, y: 8 } }); // "Type"
  const toolbar = page.locator("[data-slot=bubble-menu]").getByRole("toolbar");
  await page.keyboard.press("Alt+F10");
  await expect(toolbar.getByRole("button", { name: /^Turn into/ })).toBeFocused();
  await page.keyboard.press("Enter");
  const items = page.getByRole("menu", { name: "Turn into" }).getByRole("menuitemradio");
  const focused = () => page.evaluate(() => document.activeElement?.closest("[role^=menuitem]")?.textContent?.trim() ?? null);
  const names = await items.allTextContents();
  const walked: (string | null)[] = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("ArrowDown");
    walked.push(await focused());
  }
  expect(new Set(walked).size).toBe(3);
  expect(walked.every((name) => name !== null)).toBe(true);
  await page.keyboard.press("End");
  await expect.poll(focused).toBe(names.at(-1)?.trim());
  await page.keyboard.press("Home");
  await expect.poll(focused).toBe(names[0]?.trim());
  await page.keyboard.press("Escape");
  await expect(text).toBeFocused();

  // Shift+Tab goes back to the text; Tab on to the page's next stop after the editor, never to the page itself.
  await page.keyboard.press("Alt+F10");
  await page.keyboard.press("Shift+Tab");
  await expect(text).toBeFocused();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("Type");
  await expect(toolbar).toBeVisible();
  await page.keyboard.press("Alt+F10");
  await page.keyboard.press("Tab");
  const next = await text.evaluate((editor) => {
    const after = [...document.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, [contenteditable=true], [tabindex]")].find(
      (el) =>
        editor.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING &&
        !editor.contains(el) &&
        !el.closest("[data-slot=bubble-menu], [aria-hidden=true]") &&
        el.tabIndex >= 0 &&
        el.getClientRects().length > 0,
    );
    return after === document.activeElement && after !== document.body;
  });
  expect(next).toBe(true);
});

test("a toolbar under a resting pointer opens no menu", async ({ page }) => {
  // a toolbar coming up under a resting pointer opens no menu; moving onto Turn into opens it, and the text keeps focus
  const text = await atEnd(page);
  await page.keyboard.type("see docs");
  const select = async () => {
    for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  };
  await select();
  const turnInto = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: /^Turn into/ });
  const box = await positioned(turnInto);
  // Where the row will be, with the toolbar gone; then the toolbar comes back under the pointer.
  await page.keyboard.press("ArrowRight");
  await expect(turnInto).toBeHidden();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await select();
  await expect(turnInto).toBeVisible();
  const menu = page.getByRole("menu", { name: "Turn into" });
  await page.waitForTimeout(400);
  await expect(menu).toBeHidden();
  await expect(text).toBeFocused();

  await page.mouse.move(box.x + box.width / 2 + 4, box.y + box.height / 2);
  await expect(menu).toBeVisible();
  await expect(text).toBeFocused();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe("docs");
});

test("Turn into from a bulleted item makes a top heading", { tag: "@landing" }, async ({ page }) => {
  // Turn into from a bulleted item: the toolbar says Bulleted list, Heading 1 makes it a top-level heading, one undo restores it
  const text = await atEnd(page);
  await page.keyboard.type("- before");
  await page.keyboard.press("Enter");
  await page.keyboard.type("milk");
  await page.keyboard.press("Enter");
  await page.keyboard.type("after");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("End");
  await expect(text.locator("[data-list-kind]").filter({ hasText: /^milk$/ })).toHaveCount(1);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");

  const turnInto = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: /^Turn into/ });
  await expect(turnInto).toHaveAccessibleName("Turn into: Bulleted list");
  await turnInto.click();
  await expect(page.getByRole("menuitemradio", { name: "Bulleted list" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("menuitemradio", { name: "Text", exact: true })).toHaveAttribute("aria-checked", "false");
  await page.getByRole("menuitemradio", { name: "Heading 1", exact: true }).click();

  await expect(text.locator(":scope > h1:not([data-node=title])")).toHaveText("milk");
  await expect(text.locator("[data-list-kind]").filter({ hasText: /^milk$/ })).toHaveCount(0);
  await expect(text.locator("[data-list-kind]").filter({ hasText: /^(before|after)$/ })).toHaveCount(2);

  await page.keyboard.press("ControlOrMeta+z");
  await expect(text.locator("h1").filter({ hasText: "milk" })).toHaveCount(0);
  await expect(text.locator("[data-list-kind]").filter({ hasText: /^milk$/ })).toHaveCount(1);
});

test("the message box is the same editor, fewer extensions", async ({ page }) => {
  // the message box is the same editor with fewer extensions: Enter sends, Shift+Enter starts a line, where `- ` starts a list that Enter continues
  const slack = await openStyle(page, "Slack");
  const box = slack.getByLabel("Message #general");
  await box.click();
  await page.keyboard.type("[] not a to-do here");
  await expect(box.getByRole("checkbox")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("hello");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("there");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("- a list");
  await expect(box.locator("li")).toHaveText("a list");
  // Slack's Enter, in a list, starts the next item; on an empty one it leaves the list. Then it sends.
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(box.locator("li")).toHaveText("a list");
  await page.keyboard.type("done");
  await page.keyboard.press("Enter");
  const sent = slack.locator('[data-slot="message-text"]').last();
  await expect(sent).toHaveText("hello\nthere\na list\ndone", { useInnerText: true });
  await expect(sent.locator("li")).toHaveText("a list");
  await expect(box).toHaveText("");
});

test("`/` opens an announced, filterable block menu", { tag: "@landing" }, async ({ page }) => {
  // `/` opens the block menu at the cursor; typing filters, the arrows and Enter pick, and a screen reader hears each
  const text = await atEnd(page);
  // Said by the editor's own live region (one per editor), on the page before the menu opens.
  const regions = page.locator("[data-slot=editor-announcer]");
  await expect(regions.first()).toHaveAttribute("role", "status");
  const said = regions.filter({ hasText: /./ });
  await page.keyboard.type("/");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu).toBeVisible();
  await expect(said).toHaveText([/^Blocks, \d+ results$/]);
  // The text points into the list and stays a textbox: no aria-expanded or aria-haspopup, which a textbox doesn't take.
  await expect(text).toHaveAttribute("role", "textbox");
  await expect(text).toHaveAttribute("aria-autocomplete", "list");
  await expect(text).toHaveAttribute("aria-controls", (await menu.getAttribute("id"))!);
  await expect(text).not.toHaveAttribute("aria-expanded");
  await expect(text).not.toHaveAttribute("aria-haspopup");
  await expect(menu.getByRole("group", { name: "Basic blocks" })).toBeVisible();
  await page.keyboard.type("head");
  // Headings 1 to 4, then toggle headings 1 to 4.
  await expect(menu.getByRole("option")).toHaveCount(8);
  await expect(said).toHaveText(["Blocks, 8 results"]);
  await page.keyboard.press("ArrowDown");
  const highlighted = menu.locator("[role=option][data-highlighted]");
  await expect(highlighted).toHaveText(/Heading 2/);
  // An option's name is its label: its Markdown shortcut is hidden from it.
  await expect(highlighted).toHaveAccessibleName("Heading 2");
  // Focus stays in the text, which points a screen reader at the highlighted option, and the region says it.
  await expect(text).toBeFocused();
  await expect(text).toHaveAttribute("aria-activedescendant", (await highlighted.getAttribute("id"))!);
  await expect(said).toHaveText(["Heading 2, 2 of 8"]);
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await page.keyboard.type("Notes");
  await expect(text.locator("h2")).toHaveText("Notes");
  // The menu sits next to the `/`, below it or (near the window's bottom) above, never over the line.
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  await expect(menu).toBeVisible();
  const line = (await text.locator("p").last().boundingBox())!;
  const box = await positioned(menu);
  expect(box.y >= line.y + line.height - 1 || box.y + box.height <= line.y + 1).toBe(true);
  // Escape closes it, and the text points nowhere and the region falls silent.
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(text.locator("p").last()).toHaveText("/");
  for (const name of ["aria-autocomplete", "aria-controls", "aria-activedescendant"]) await expect(text).not.toHaveAttribute(name);
  await expect(said).toHaveCount(0);
});

test("`@` in a message box mentions someone, then Enter sends", { tag: "@landing" }, async ({ page }) => {
  const slack = await openStyle(page, "Slack");
  await slack.getByLabel("Message #general").click();
  await page.keyboard.type("thanks @gra");
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(page.getByRole("option")).toContainText("Grace Hopper");
  await page.keyboard.press("Enter");
  await page.keyboard.type("!");
  await page.keyboard.press("Enter");
  await expect(slack.locator('[data-slot="message-text"]').last()).toHaveText("thanks @Grace Hopper !");
});
