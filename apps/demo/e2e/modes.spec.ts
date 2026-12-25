import { expect, test } from "./test";

test("modes: view, comment and suggest behave", { tag: "@landing" }, async ({ page }) => {
  // modes: viewing and commenting leave the page as it is, commenting adds comments, suggesting keeps edits as suggestions
  await page.goto("/examples/modes/");
  const text = page.getByLabel("Page in modes");
  const status = page.locator("[data-slot=modes-status]");
  const choose = (mode: string) => page.locator("label", { hasText: mode }).click();
  const before = await text.textContent();

  // Viewing: nothing typed, pressed, pasted or ticked changes the page; no handle and no toolbar.
  await choose("Viewing");
  await expect(text).toHaveAttribute("aria-readonly", "true");
  await expect(text).toHaveAttribute("aria-description", "Viewing only");
  const paragraph = text.locator(":scope > p").first();
  await paragraph.click();
  await page.keyboard.type("typed");
  for (const key of ["Enter", "Backspace", "Tab", "/"]) await page.keyboard.press(key);
  // Text a tool inserts with no beforeinput (execCommand: a text expander, a grammar extension) is put back.
  await paragraph.click();
  await page.evaluate(() => document.execCommand("insertText", false, "EXEC"));
  await expect(text).not.toContainText("EXEC");
  await page.locator("[data-slot=checklist-box]").click();
  await expect(text.locator("[data-node=checklist-item]")).toHaveAttribute("data-checked", "false");
  await expect(page.locator("[data-slot=checklist-box]")).toHaveAttribute("aria-readonly", "true");
  await paragraph.hover();
  await expect(page.locator("[data-slot=block-handle]")).toHaveCount(0);
  await paragraph.dblclick();
  await expect(page.locator("[data-slot=bubble-menu]")).toBeHidden();
  await expect(text).toHaveText(before!);
  // A link opens on click, in a new tab (stood in for, so the test stays offline).
  await page.evaluate(() => {
    const opened: unknown[][] = [];
    Object.assign(window, { opened, open: (...args: unknown[]) => opened.push(args) && null });
  });
  await text.getByRole("link", { name: "ProseMirror guide" }).click();
  expect(await page.evaluate(() => (window as unknown as { opened: unknown[][] }).opened)).toEqual([
    ["https://prosemirror.net", "_blank", "noopener,noreferrer"],
  ]);

  // Commenting: the toolbar over selected text has Comment and nothing else.
  await choose("Commenting");
  await expect(text).toHaveAttribute("aria-readonly", "true");
  await text.locator("h2").dblclick({ position: { x: 12, y: 12 } });
  const toolbar = page.locator("[data-slot=bubble-menu]");
  await expect(toolbar.getByRole("button")).toHaveText(["Comment"]);
  await toolbar.getByRole("button", { name: "Comment" }).click();
  await expect(text.locator("[data-comment]")).toHaveCount(1);
  await expect(status).toContainText("1 comment");
  await paragraph.click();
  await page.keyboard.type("typed");
  await page.keyboard.press("Enter");
  await expect(text).toHaveText(before!);

  // Suggesting: typing is kept as an insertion; editing accepts it.
  await choose("Suggesting");
  await expect(text).toHaveAttribute("contenteditable", "true");
  await expect(text).not.toHaveAttribute("aria-readonly", "true");
  await expect(page.locator("[data-slot=checklist-box]")).not.toHaveAttribute("aria-readonly", "true");
  await text.locator("h2").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" soon");
  await expect(text.locator("ins")).toHaveText(" soon");
  await expect(status).toContainText("1 suggestion");
  await choose("Editing");
  await page.getByRole("button", { name: "Accept all" }).click();
  await expect(text.locator("ins")).toHaveCount(0);
  await expect(text.locator("h2")).toHaveText("Launch plan soon");
});

test("read-only modes: the keyboard alone selects and comments", async ({ page }) => {
  // with no pointer, the read-only text has a caret: Shift+arrows select, Alt+F10 reaches Comment, Enter comments, and no key changes the page
  await page.goto("/examples/modes/");
  const text = page.getByLabel("Page in modes");
  const before = await text.textContent();
  const selected = () => page.evaluate(() => getSelection()?.toString() ?? "");
  for (const mode of ["Viewing", "Commenting"]) {
    await page.locator("label", { hasText: mode }).click();
    for (let i = 0; i < 10 && !(await text.evaluate((root) => root === document.activeElement)); i++) await page.keyboard.press("Tab");
    await expect(text).toBeFocused();
    await page.keyboard.press("ControlOrMeta+ArrowUp");
    for (let i = 0; i < 6; i++) await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(selected).toMatch(/^Launch/);
    for (const key of ["a", "Enter", "Backspace", "Delete", "ControlOrMeta+b", "ControlOrMeta+x", "ControlOrMeta+v", "ControlOrMeta+z"])
      await page.keyboard.press(key);
    await expect(text).toHaveText(before!);
    await page.keyboard.press("Shift+ArrowRight");
    await expect.poll(selected).not.toBe("");
  }
  await page.keyboard.press("Alt+F10");
  const comment = page.locator("[data-slot=bubble-menu]").getByRole("button", { name: "Comment" });
  await expect(comment).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot=modes-status]")).toContainText("1 comment");
  await expect(text).toHaveText(before!);
});

test("commenting: a double-click after a click away selects it", async ({ page }) => {
  // the selection a click outside leaves behind is never drawn back over the next double-click, and Comment lands on it
  await page.goto("/examples/modes/");
  const text = page.getByLabel("Page in modes");
  await page.locator("label", { hasText: "Commenting" }).click();
  const paragraph = text.locator(":scope > p").first();
  const box = (await paragraph.boundingBox())!;
  await page.mouse.move(box.x + 2, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + 100, box.y + 10, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => getSelection()?.toString().length ?? 0)).toBeGreaterThan(0);
  const viewport = page.viewportSize()!;
  await page.mouse.click(viewport.width - 5, viewport.height - 5);
  const word = await text.evaluate((root) => {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent?.indexOf("reads") ?? -1;
      if (at < 0) continue;
      const range = document.createRange();
      range.setStart(node, at + 1);
      range.setEnd(node, at + 2);
      const { x, y, width, height } = range.getBoundingClientRect();
      return { x: x + width / 2, y: y + height / 2 };
    }
    return null;
  });
  await page.mouse.dblclick(word!.x, word!.y);
  await expect.poll(() => page.evaluate(() => getSelection()?.toString().trim())).toBe("reads");
  await page.locator("[data-slot=bubble-menu]").getByRole("button", { name: "Comment" }).click();
  await expect(text.locator("[data-comment]")).toHaveText(["reads"]);
});

test("Suggest edits in the block menu toggles suggesting", async ({ page }) => {
  // the block menu's Suggest edits switches the page to suggesting and back, as its mode picker shows
  await page.goto("/examples/modes/");
  const text = page.getByLabel("Page in modes");
  const status = page.locator("[data-slot=modes-status]");
  await text.locator(":scope > p").first().click();
  await page.keyboard.press("ControlOrMeta+/");
  const suggest = page.getByRole("menu", { name: "Block" }).getByRole("menuitemcheckbox", { name: "Suggest edits" });
  await expect(suggest).toHaveAttribute("aria-checked", "false");
  await suggest.click();
  await expect(page.getByRole("radio", { name: "Suggesting" })).toBeChecked();
  await text.locator(":scope > p").first().click();
  await page.keyboard.type("new");
  await expect(status).toContainText("1 suggestion");
  await page.keyboard.press("ControlOrMeta+Shift+Alt+x");
  await expect(page.getByRole("radio", { name: "Editing" })).toBeChecked();
});
