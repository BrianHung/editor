import type { Page } from "@playwright/test";
import { expect, test } from "./test";

// A composer keeps the keyboard: after a send, a Stop, a pick from any of its menus and Escape out of
// any of its popovers, focus is still in its text with the caret where it was, so a keyboard or
// screen reader user can go on typing. Each composer the site shows: the hosts' scenes, the recipes
// and the guides.
const COMPOSERS = [
  { url: "/gallery/#claude", text: "How can I help you today?", triggers: ["/", "@"], buttons: [/^Add files/, /^Model:/, /^Permission mode/] },
  { url: "/gallery/#chatgpt", text: "Ask ChatGPT", triggers: ["/", "@"], buttons: [/^Add files/, /^Select ChatGPT model/] },
  { url: "/gallery/#slack", text: "Message #general", triggers: ["@", ":sm"], buttons: [/^Emoji$/] },
  { url: "/examples/guide-chat-composer/", text: "Message #general", triggers: ["@", "#"], buttons: [/^Emoji$/] },
  { url: "/examples/guide-prompt-box/", text: "How can I help you today?", triggers: ["/"], buttons: [/^Add files/, /^Model:/] },
  { url: "/examples/message-composer/", text: "Message, or paste a file", triggers: [], buttons: [] },
];

/** Where focus and the caret are: the editable focus is in, and the caret's text and offset. */
const caret = (page: Page) =>
  page.evaluate(() => {
    const editable = document.activeElement?.closest('[contenteditable="true"]');
    const selection = getSelection();
    return {
      label: editable?.getAttribute("aria-label") ?? null,
      at: selection?.anchorNode ? `${selection.anchorNode.textContent}@${selection.anchorOffset}` : null,
    };
  });

test("a composer keeps focus and the caret through sends and menus", async ({ page }) => {
  // after send, Stop, a pick from `/`, `@`, + or the model menu, and Escape, focus stays in the composer's text where it was
  for (const { url, text, triggers, buttons } of COMPOSERS) {
    await page.goto(url);
    const where = `${url} (${text})`;
    await page.getByRole("textbox", { name: text, exact: true }).first().click();
    await page.keyboard.type("draft");
    const at = await caret(page);
    expect(at.label, where).toBe(text);

    // Its menus and popovers, before a send changes the box around them.
    const popup = page.locator('[role="menu"][data-open], [role="dialog"][data-open]');
    for (const name of buttons) {
      await page.getByRole("button", { name }).first().click();
      await expect(popup).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(popup).toBeHidden();
      await expect.poll(() => caret(page), `${where}: Escape out of ${name}`).toEqual(at);
      await page.getByRole("button", { name }).first().click();
      await expect(popup).toBeVisible();
      const choice = page.locator('[role="menuitemradio"]:not([aria-checked="true"]):visible').first();
      if (await choice.count()) {
        await choice.click();
        await expect.poll(() => caret(page), `${where}: a pick from ${name}`).toEqual(at);
      } else await page.keyboard.press("Escape");
      await expect(popup).toBeHidden();
    }

    // Its `/`, `@` and `:` menus, each opened at the start of the text.
    for (const trigger of triggers) {
      const menu = page.getByRole("listbox");
      for (const close of ["Escape", "Enter"]) {
        await page.keyboard.press("ControlOrMeta+A");
        await page.keyboard.press("Backspace");
        await page.keyboard.type(trigger);
        await expect(menu, `${where}: ${trigger} opens its menu`).toBeVisible();
        await page.keyboard.press(close);
        await expect(menu).toBeHidden();
        await expect.poll(async () => (await caret(page)).label, `${where}: ${close} in ${trigger}`).toBe(text);
      }
    }

    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type("hello");
    await page.keyboard.press("Enter");
    const label = (await caret(page)).label;
    expect(label, `${where}: after a send`).not.toBeNull();
    await page.keyboard.type("next");
    await expect(page.getByRole("textbox", { name: label ?? "", exact: true }).first(), `${where}: typing after a send`).toContainText("next");

    const stop = page.getByRole("button", { name: "Stop" });
    if (await stop.isVisible()) {
      await stop.click();
      await expect.poll(async () => (await caret(page)).label, `${where}: after Stop`).toBe(label);
    }
  }
});
