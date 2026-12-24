import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";

// The guides' (apps/site, Guides) last steps: each one is the app a reader builds, and this drives the
// interactions that app's users notice most. The earlier steps are the same file with less in it.

/** The guide's last step, on its example page: the steps render in order, so it is the last editor there. */
async function lastStep(page: Page, guide: string, label: string): Promise<Locator> {
  await page.goto(`/examples/guide-${guide}/`);
  const text = page.getByLabel(label, { exact: true }).last();
  await text.scrollIntoViewIfNeeded();
  await expect(text).toBeVisible();
  return text;
}

test("page guide: Markdown, /, toolbar, @, comments", { tag: "@landing" }, async ({ page }) => {
  const text = await lastStep(page, "doc-editor", "Page text");
  await text.locator("p").last().click();

  // Markdown: `## ` makes a heading.
  await page.keyboard.type("## Goals");
  await expect(text.locator("h2")).toHaveText("Goals");
  await page.keyboard.press("Enter");

  // `/` lists the blocks, filtered as you type; Enter makes the one highlighted.
  await page.keyboard.type("/callout");
  await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option").first()).toContainText("Callout");
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-node=callout]")).toHaveCount(1);
  await page.keyboard.type("Ship on Friday");

  // `@` mentions a person, one unit in the text.
  await page.keyboard.type(" with @grace");
  await expect(page.getByRole("listbox", { name: "Mentions" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-node=callout] [data-node=mention]")).toHaveText("@Grace Hopper");

  // Selected text shows the toolbar; Comment opens the comment box, a sent comment marks its text,
  // and a click on the text opens its thread.
  await text.locator("[data-node=callout] p").click({ position: { x: 2, y: 8 } });
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowRight");
  const toolbar = page.getByRole("toolbar", { name: "Formatting" });
  await toolbar.getByRole("button", { name: "Bold" }).click();
  await expect(text.locator("[data-node=callout] strong")).toHaveText("Ship");
  await toolbar.getByRole("button", { name: "Comment" }).click();
  await page.keyboard.type("Which Friday?");
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-comment]")).toHaveText("Ship");
  await text.locator("[data-comment]").click();
  await expect(page.getByRole("dialog", { name: "Comments" }).getByRole("article")).toHaveText([/Which Friday\?/]);
});

test("channel box guide: send, format, mentions, link, edit", { tag: "@landing" }, async ({ page }) => {
  const box = await lastStep(page, "chat-composer", "Message #general");
  await box.click();
  const sent = page.locator("[data-slot=message]");

  // `*bold*` is bold, as chat apps write it, and the formatting row unfolds; Enter sends.
  await page.keyboard.type("ship *today*");
  await expect(box.locator("strong")).toHaveText("today");
  await page.keyboard.press("Enter");
  await expect(sent.last().locator("strong")).toHaveText("today");
  await expect(box).toHaveText("");

  // `@` mentions a person and `#` a channel.
  await page.keyboard.type("ask @grace");
  await page.keyboard.press("Enter");
  await page.keyboard.type("in #des");
  await expect(page.getByRole("listbox", { name: "Channels" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(box.locator("[data-node=mention]")).toHaveText(["@Grace Hopper", "#design"]);

  // Backspace after a mention turns it back into text and reopens its list.
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(box.locator("[data-node=mention]")).toHaveCount(1);
  await expect(page.getByRole("listbox", { name: "Channels" })).toBeVisible();
  await page.keyboard.press("Escape");

  // ⌘⇧U opens the link dialog with the selected text.
  await page.keyboard.type(" docs");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+Shift+u");
  const dialog = page.getByRole("dialog", { name: "Add link" });
  await expect(dialog.getByRole("textbox", { name: "Text" })).toHaveValue("docs");
  await dialog.getByRole("textbox", { name: "Link" }).fill("example.com");
  await page.keyboard.press("Enter");
  await expect(box.locator('a[href="https://example.com"]')).toHaveText("docs");
  // Enter sends once the dialog has closed and the box has its focus back.
  await expect(dialog).toBeHidden();
  await expect(box).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(sent).toHaveCount(2);

  // ↑ in the empty box opens the last message to edit; Save puts it back in its place.
  await page.keyboard.press("ArrowUp");
  await expect(box).toContainText("docs");
  await page.keyboard.type("!");
  await page.keyboard.press("Enter");
  await expect(sent).toHaveCount(2);
  await expect(sent.last()).toContainText("docs!");
});

test("channel box guide: headings and dividers send as written", { tag: "@landing" }, async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const box = await lastStep(page, "chat-composer", "Message #general");
  await box.click();
  await page.keyboard.type("## hi");
  await expect(box.locator("h2")).toHaveText("hi");
  await page.keyboard.press("Enter");
  await page.keyboard.type("---then");
  await expect(box.locator("hr")).toHaveCount(1);
  await page.keyboard.press("Enter");
  const sent = page.locator("[data-slot=message]");
  await expect(sent.locator("h2")).toHaveText("hi");
  await expect(sent.locator("hr")).toHaveCount(1);
  expect(errors).toEqual([]);
});

test("issue guide: quotes, code, toolbar, keys, @, comment", { tag: "@landing" }, async ({ page }) => {
  const text = await lastStep(page, "issue-editor", "Issue description");
  await text.locator(":scope > p").last().click();

  // `> ` makes a quote that goes on line by line; ``` and a space make a code block.
  await page.keyboard.type("> one");
  await page.keyboard.press("Enter");
  await page.keyboard.type("two");
  await expect(text.locator("blockquote p")).toHaveText(["one", "two"]);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.type("``` ");
  await expect(text.locator("pre")).toHaveCount(1);
  await page.keyboard.type("x = 1");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Enter");

  // ⌘⇧9 is a numbered list here, ahead of the page's quote.
  await page.keyboard.type("first");
  await page.keyboard.press("ControlOrMeta+Shift+9");
  await expect(text.locator("ol li")).toHaveText("first");
  await expect(text.locator("blockquote")).toHaveCount(1);

  // `@` lists issues; a pick is a mention.
  await page.keyboard.type(" see @ENG-5");
  await page.keyboard.press("Enter");
  await expect(text.locator("ol [data-node=mention]")).toContainText("Toolbar flips near the top");

  // Selected text shows the toolbar above it.
  await text.locator("ol li p").click({ position: { x: 2, y: 8 } });
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowRight");
  await page.getByRole("toolbar", { name: "Formatting" }).getByRole("button", { name: "Bold" }).click();
  await expect(text.locator("ol strong")).toHaveText("first");

  // The comment box: Enter starts a line, ⌘Enter sends.
  const box = page.getByLabel("Leave a comment…", { exact: true }).last();
  await box.click();
  await page.keyboard.type("Looks good");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Ship it");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.getByRole("article", { name: "Comment" })).toHaveText("Looks good\nShip it");
});

test("prompt box guide: marks, / skills, paste, stop, ↑", { tag: "@landing" }, async ({ page }) => {
  const box = await lastStep(page, "prompt-box", "How can I help you today?");
  await box.click();

  // `**bold**` is bold, its asterisks shown while the caret is in it; ⌘B is left to the app.
  await page.keyboard.type("plan **this week**");
  await expect(box.locator("strong")).toContainText("this week");
  await expect(box).toContainText("**");
  await page.keyboard.type(" for ");
  await expect(box).not.toContainText("**");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("us");
  await expect(box.locator("strong")).toHaveCount(1);

  // `/` lists commands and skills: a skill goes in as one unit, a command turns on as a pill.
  await page.keyboard.type(" with /xl");
  await expect(page.getByRole("listbox", { name: "Commands" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(box.locator("[data-node=mention]")).toHaveText("/xlsx");
  await page.keyboard.type(" /resea");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove research" })).toBeVisible();

  // A long paste is a card in the tray, not text.
  await box.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "row\n".repeat(1250));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole("listitem", { name: "row" }).last()).toContainText("1,250 lines");

  // Enter sends; the reply streams with Stop in Send's place, and the box docks under the conversation.
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot=message][data-variant=bubble]").last()).toContainText("this week");
  const stop = page.getByRole("button", { name: "Stop" });
  await expect(stop).toBeVisible();
  await expect(page.locator("[data-slot=message-composer]").last()).toHaveAttribute("data-docked", "");
  await stop.click();
  await expect(stop).toBeHidden();

  // ↑ in the empty box brings back the last message.
  await box.click();
  await page.keyboard.press("ArrowUp");
  await expect(box).toContainText("this week");
});

// The samples the docs show as files to copy: the owned view is message-composer.spec.ts's, the
// unstyled notes unstyled.spec.ts's, and the selection toolbar is here.
test("own selection toolbar: shows over a selection, formats, and makes a heading", async ({ page }) => {
  await page.goto("/examples/formatting-toolbar/");
  const text = page.getByRole("textbox", { name: "Own toolbar" });
  await text.scrollIntoViewIfNeeded();
  const toolbar = page.getByRole("toolbar", { name: "Selection" });
  await expect(toolbar).toBeHidden();
  await text.getByText("Select a word").dblclick({ position: { x: 4, y: 6 } });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole("button", { name: "Bold" }).click();
  await expect(text.locator("strong")).toHaveText("Select");
  await expect(toolbar.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "true");
  await toolbar.getByRole("button", { name: /Heading 1/ }).click();
  await expect(text.locator("h1")).toHaveCount(1);
  await expect(text).toBeFocused();
});
