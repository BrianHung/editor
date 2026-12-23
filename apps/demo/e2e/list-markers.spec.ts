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

// A toggle with a numbered list in it, four levels deep, added to the sample lists.
const DEEP =
  '<ul data-node="toggle_list"><li><p>toggle</p><ol><li><p>one</p><ol><li><p>two</p><ol><li><p>three</p><ol><li><p>four</p></li></ol></li></ol></li></ol></li></ol></li></ul>';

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
