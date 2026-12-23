import { expect, type Locator, test } from "@playwright/test";

// Every look draws exactly one marker per list item, at every level, in both list models and both
// color schemes: a bullet, a number, a checkbox or a toggle's arrow, never a look's own marker over
// the browser's.
const LOOKS = ["notion", "linear", "slack", "claude", "chatgpt"] as const;
const LABEL = { notion: "Notion", linear: "Linear", slack: "Slack", claude: "Claude", chatgpt: "ChatGPT" };

/** Each item's markers: the browser's list marker, a `::before` that draws one, and a checkbox or toggle arrow. */
const markersPerItem = (editor: Locator) =>
  editor.evaluate((root) => {
    const drawn = (el: Element, pseudo: string) => {
      const content = getComputedStyle(el, pseudo).content;
      return content !== "none" && content !== "normal" && content !== '""' ? 1 : 0;
    };
    const native = (el: Element) => {
      const style = getComputedStyle(el);
      return style.display === "list-item" && style.listStyleType !== "none" && style.visibility !== "hidden" ? 1 : 0;
    };
    // A to-do's box and a toggle's arrow, the item's own and not a nested item's.
    const control = (el: Element) =>
      el.querySelectorAll(
        ':scope > [data-slot="checklist-box"], :scope > .list-marker > [data-slot="checklist-box"], :scope > :first-child [data-slot="toggle-button"], :scope > .list-content > :first-child [data-slot="toggle-button"]',
      ).length;
    const items = [
      ...[...root.querySelectorAll("li, [data-node='checklist_item']")].map((item) => ({ item, marker: item })),
      ...[...root.querySelectorAll(".prosemirror-flat-list")].map((item) => ({ item, marker: item.querySelector(":scope > .list-marker") ?? item })),
    ];
    return items.map(({ item, marker }) => ({
      text: (item.textContent ?? "").trim().slice(0, 30),
      count: native(item) + drawn(item, "::before") + (marker === item ? 0 : native(marker) + drawn(marker, "::before")) + control(item),
    }));
  });

/** `kind` lists nested `depth` deep, an item at each level named by its level: "bullet 1", "bullet 2"… */
const nested = (kind: "ul" | "ol", depth: number, level = 1): string =>
  level > depth ? "" : `<${kind}><li><p>${kind === "ul" ? "bullet" : "number"} ${level}</p>${nested(kind, depth, level + 1)}</li></${kind}>`;
const DEPTH = 9;
// Nine levels of bullets and of numbers, and a toggle with a numbered list in it, added to the sample lists.
const DEEP = `${nested("ul", DEPTH)}${nested("ol", DEPTH)}<ul data-node="toggle_list"><li><p>toggle</p><ol><li><p>one</p><ol><li><p>two</p><ol><li><p>three</p><ol><li><p>four</p></li></ol></li></ol></li></ol></li></ol></li></ul>`;

/** The counter style each of the pasted items "bullet 1"… and "number 1"… is marked in. */
const markerStyles = (editor: Locator) =>
  editor.evaluate((root) => {
    const style = (el: Element) => {
      const own = getComputedStyle(el);
      for (const pseudo of ["::before", "::marker"]) {
        // a counter in its default style, decimal, is written without it
        const found = /counter\([\w-]+(?:,\s*([\w-]+))?\)/.exec(getComputedStyle(el, pseudo).content);
        if (found) return found[1] ?? "decimal";
      }
      return own.display === "list-item" ? own.listStyleType : null;
    };
    const out: Record<string, string | null> = {};
    for (const p of root.querySelectorAll("p")) {
      const name = p.textContent?.trim() ?? "";
      if (!/^(bullet|number) \d$/.test(name)) continue;
      const item = p.closest("li, .prosemirror-flat-list");
      const marker = item?.querySelector(":scope > .list-marker");
      out[name] = (marker && style(marker)) ?? (item && style(item));
    }
    return out;
  });

/** Pastes `html` over the editor's last, empty paragraph. */
async function pasteAtEnd(editor: Locator, html: string) {
  await editor.locator(":scope > p").last().click();
  await editor.evaluate((el, html) => {
    const data = new DataTransfer();
    data.setData("text/html", html);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  }, html);
  await expect(editor.getByText("four", { exact: true })).toBeVisible();
}

for (const look of LOOKS)
  test(`${LABEL[look]} draws one marker per list item`, { tag: "@landing" }, async ({ browser }) => {
    // nested bullets, numbers, to-dos and toggles in either list model and either scheme draw one marker an item
    for (const colorScheme of ["light", "dark"] as const) {
      const context = await browser.newContext({ colorScheme });
      const page = await context.newPage();
      await page.goto(`/gallery/#${look}`);
      for (const model of ["nested", "flat"]) {
        const editor = page.getByRole("textbox", { name: `${LABEL[look]} ${model} lists`, exact: true });
        await pasteAtEnd(editor, DEEP);
        const items = await markersPerItem(editor);
        expect(items.length).toBeGreaterThan(10);
        expect(items.filter((item) => item.count !== 1).map((item) => `${colorScheme} ${model}: ${item.count} on "${item.text}"`)).toEqual([]);
      }
      await context.close();
    }
  });

for (const look of LOOKS)
  test(`${LABEL[look]} cycles its list markers at any depth`, async ({ page }) => {
    // past the levels the tokens name, each level is marked as the one three above it (Claude's as the third), in both list models
    test.fixme(look !== "notion" && look !== "claude", "The base's own markers stop changing at level 6, until packages/react's content.css cycles them.");
    await page.goto(`/gallery/#${look}`);
    for (const model of ["nested", "flat"]) {
      const editor = page.getByRole("textbox", { name: `${LABEL[look]} ${model} lists`, exact: true });
      await pasteAtEnd(editor, DEEP);
      const styles = await markerStyles(editor);
      for (const kind of ["bullet", "number"])
        for (let level = 4; level <= DEPTH; level++)
          expect(styles[`${kind} ${level}`], `${model} ${kind} ${level}`).toBe(styles[`${kind} ${look === "claude" ? 3 : level - 3}`]);
    }
  });
