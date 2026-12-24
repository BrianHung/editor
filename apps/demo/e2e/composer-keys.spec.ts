import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";

// Each host's message keys, as its demo composes them from key behaviours (`sendOnEnter()`,
// `newLineOnEnter()`, `continueListOnSend()`): what sends, what starts a line,
// what Enter does in a list, that an open menu takes Escape before the box, and that Enter while an
// IME composes never sends.

interface Host {
  name: string;
  /** The page, and the box focused in it; `shown` finds a sent message. */
  open: (page: Page) => Promise<{ box: Locator; shown: (text: string) => Locator }>;
  send: string;
  newLine: string;
  /** Whether Enter in a list starts the next item (else it sends, and Shift+Enter does). */
  enterInList: boolean;
  /** Whether `- ` makes a list at all. */
  lists: boolean;
}

const MOD_ENTER = "ControlOrMeta+Enter";

/** `text` in a sent message under `region`: not in a box being typed in. */
const sent = (region: Locator, text: string) =>
  region.getByText(text).and(region.page().locator(":not([contenteditable=true], [contenteditable=true] *)")).first();

async function gallery(page: Page, style: string, label: string) {
  await page.goto(`/gallery/#${style.toLowerCase()}`);
  const region = page.getByRole("region", { name: style }).first();
  const box = region.getByLabel(label);
  await box.scrollIntoViewIfNeeded();
  await box.click();
  return { box, shown: (text: string) => sent(page.getByRole("region", { name: style }), text) };
}

async function comments(page: Page, thread: number, label: string) {
  await page.goto("/examples/comment-composer/");
  const region = page.locator("[data-style]").nth(thread);
  const box = region.getByLabel(label);
  await box.scrollIntoViewIfNeeded();
  await box.click();
  return { box, shown: (text: string) => sent(region, text) };
}

/** A box on the message-composer examples page: one in a view the app owns, one in the app's own schema. */
async function example(page: Page, label: string) {
  await page.goto("/examples/message-composer/");
  const box = page.getByRole("textbox", { name: label });
  await box.scrollIntoViewIfNeeded();
  await box.click();
  const region = box.locator("xpath=ancestor::*[@data-slot='composer' or @data-slot='message-composer'][1]/..");
  return { box, shown: (text: string) => sent(region, text) };
}

const hosts: Host[] = [
  { name: "Slack", open: (page) => gallery(page, "Slack", "Message #general"), send: "Enter", newLine: "Shift+Enter", enterInList: true, lists: true },
  { name: "ChatGPT", open: (page) => gallery(page, "ChatGPT", "Ask ChatGPT"), send: "Enter", newLine: "Shift+Enter", enterInList: false, lists: true },
  {
    name: "Claude",
    open: (page) => gallery(page, "Claude", "How can I help you today?"),
    send: "Enter",
    newLine: "Shift+Enter",
    enterInList: false,
    lists: true,
  },
  { name: "Linear comment", open: (page) => comments(page, 0, "Leave a comment…"), send: MOD_ENTER, newLine: "Enter", enterInList: true, lists: true },
  { name: "Notion comment", open: (page) => comments(page, 1, "Add a comment…"), send: "Enter", newLine: "Shift+Enter", enterInList: false, lists: false },
  // The same parts on a view the app owns, through Editor.Provider, and in a schema the app made.
  { name: "Owned view", open: (page) => example(page, "Describe the issue"), send: MOD_ENTER, newLine: "Enter", enterInList: true, lists: true },
  {
    name: "Own schema",
    open: (page) => example(page, "Message in the app's schema"),
    send: "Enter",
    newLine: "Shift+Enter",
    enterInList: false,
    lists: true,
  },
];

for (const host of hosts)
  test.describe(host.name, () => {
    // Linear's ⌘Enter is a landing journey; Slack's Enter is in editing's `@` journey.
    test("the send key sends; the new-line key starts a line", { tag: host.name === "Linear comment" ? "@landing" : [] }, async ({ page }) => {
      const { box, shown } = await host.open(page);
      await page.keyboard.type("first line");
      await page.keyboard.press(host.newLine);
      await page.keyboard.type("second line");
      await expect(box.locator(":scope > p")).toHaveCount(2);
      // The other key doesn't send: Shift+Enter in a box whose Enter sends, Enter in Linear's.
      await expect(shown("second line")).toHaveCount(0);
      await page.keyboard.press(host.send);
      await expect(shown("second line")).toBeVisible();
    });

    // Lists and an IME's Enter run on one host: every host composes the same key behaviours, whose
    // own tests (packages/composer/test/composer.test.ts, ime-enter.test.ts) cover each.
    if (host.name !== "Slack") return;

    test(host.lists ? "Enter in a list" : "- is text: no lists", async ({ page }) => {
      const { box, shown } = await host.open(page);
      await page.keyboard.type("- one");
      if (!host.lists) {
        await expect(box.locator("li")).toHaveCount(0);
        await page.keyboard.press(host.send);
        await expect(shown("- one")).toBeVisible();
        return;
      }
      await expect(box.locator("li")).toHaveCount(1);
      // The next item, by Enter where it does that, else by the new-line key; nothing is sent.
      const next = host.enterInList ? "Enter" : "Shift+Enter";
      await page.keyboard.press(next);
      await page.keyboard.type("two");
      await expect(box.locator("li")).toHaveText(["one", "two"]);
      // On an empty item it leaves the list.
      await page.keyboard.press(next);
      await page.keyboard.press(next);
      await expect(box.locator("li")).toHaveCount(2);
      await expect(box.locator(":scope > p")).toHaveCount(1);
      await page.keyboard.type("after");
      await page.keyboard.press(host.send);
      await expect(shown("after")).toBeVisible();
    });

    test("Enter while an IME composes never sends", async ({ page }) => {
      const { box, shown } = await host.open(page);
      await page.keyboard.type("にほん");
      // As a Japanese IME confirms its text with Enter: the keydown comes inside the composition.
      await box.evaluate((el, mod) => {
        const mac = /Mac/.test(navigator.platform);
        el.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true, data: "" }));
        // The host's send key, Enter or ⌘Enter, as the IME's keydown.
        const keys = { metaKey: mod && mac, ctrlKey: mod && !mac };
        el.dispatchEvent(
          new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 229, isComposing: true, bubbles: true, cancelable: true, ...keys }),
        );
      }, host.send === MOD_ENTER);
      await expect(box).toContainText("にほん");
      await expect(shown("にほん")).toHaveCount(0);
      await box.evaluate((el) => el.dispatchEvent(new CompositionEvent("compositionend", { bubbles: true, data: "" })));
      await page.keyboard.press(host.send);
      await expect(shown("にほん")).toBeVisible();
    });
  });

test("an open menu takes Escape before the box", async ({ page }) => {
  // an open menu takes Escape before the box: Slack's @ menu closes, and the text stays
  const { box } = await gallery(page, "Slack", "Message #general");
  await page.keyboard.type("hi @");
  const menu = page.getByRole("listbox", { name: "People" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(box).toHaveText("hi @");
});

test("message box: ↑ edits the last message", async ({ page }) => {
  const { box } = await gallery(page, "Slack", "Message #general");
  const slack = page.getByRole("region", { name: "Slack" }).first();
  await page.keyboard.type("A message to fix");
  await page.keyboard.press("Enter");
  await expect(slack.locator("[data-slot=message-text]").getByText("A message to fix")).toBeVisible();
  // With text in the box, ↑ is the caret's.
  await page.keyboard.type("draft");
  await page.keyboard.press("ArrowUp");
  const editor = slack.locator("[data-slot=message-composer][data-editing]");
  await expect(editor).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("ArrowUp");
  await expect(editor).toBeVisible();
  await expect(editor.getByRole("textbox")).toHaveText("A message to fix");
  await expect(editor.getByRole("textbox")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(editor).toHaveCount(0);
  await box.click();
  await page.keyboard.press("ArrowUp");
  await expect(editor.getByRole("textbox")).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.type(", fixed");
  await page.keyboard.press("Enter");
  await expect(editor).toHaveCount(0);
  await expect(slack.locator("[data-slot=message-text]").getByText("A message to fix, fixed")).toBeVisible();
});

test("message box: Enter adds a list item, Send sends", async ({ page }) => {
  // Slack: in a list Enter starts an item, and the Send button sends: the list key is the key's alone
  const { box, shown } = await gallery(page, "Slack", "Message #general");
  await page.keyboard.type("- one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two");
  await expect(box.locator("li")).toHaveText(["one", "two"]);
  const composer = box.locator("xpath=ancestor::*[@data-slot='message-composer'][1]");
  await composer.getByRole("button", { name: "Send now" }).click();
  await expect(shown("two")).toBeVisible();
  await expect(box.locator("li")).toHaveCount(0);
});

test("message box: editing puts the caret at the end", async ({ page }) => {
  // Slack: editing a message puts the caret at its end, so typing goes on from what was sent
  const { box } = await gallery(page, "Slack", "Message #general");
  const slack = page.getByRole("region", { name: "Slack" }).first();
  await page.keyboard.type("Ship it");
  await page.keyboard.press("Enter");
  await expect(slack.locator("[data-slot=message-text]").getByText("Ship it")).toBeVisible();
  await box.click();
  await page.keyboard.press("ArrowUp");
  const editor = slack.locator("[data-slot=message-composer][data-editing]");
  await expect(editor.getByRole("textbox")).toBeFocused();
  await page.keyboard.type(" today");
  await expect(editor.getByRole("textbox")).toHaveText("Ship it today");
});

test("page comment: / lists comment blocks; mention opens @", async ({ page }) => {
  // Notion comment: / lists what a comment holds, not a page's blocks; a mention from it opens @
  const { box } = await comments(page, 1, "Add a comment…");
  await page.keyboard.type("/");
  const commands = page.getByRole("listbox", { name: "Blocks" });
  await expect(commands.getByRole("option")).toHaveText([/Mention a person or page/, /Emoji/, /Inline code/]);
  await page.keyboard.press("Enter");
  await expect(commands).toHaveCount(0);
  await expect(box).toHaveText("@");
  await expect(page.getByRole("listbox", { name: "Mentions" })).toBeVisible();
});
