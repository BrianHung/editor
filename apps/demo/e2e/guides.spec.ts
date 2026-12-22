import { expect, type Locator, type Page, test } from "@playwright/test";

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

test("page guide: Markdown, /, toolbar, @, comments, words", async ({ page }) => {
  const text = await lastStep(page, "notion-page", "Page text");
  await text.locator("p").last().click();

  // Markdown: `## ` makes a heading.
  await page.keyboard.type("## Goals");
  await expect(text.locator("h2")).toHaveText("Goals");
  await page.keyboard.press("Enter");

  // `/` lists the blocks by their German names, filtered as you type; Enter makes the one highlighted.
  await page.keyboard.type("/hinweis");
  await expect(page.getByRole("listbox", { name: "Blöcke" }).getByRole("option").first()).toContainText("Hinweis");
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-node=callout]")).toHaveCount(1);
  await page.keyboard.type("Ship on Friday");

  // `@` mentions a person, one unit in the text.
  await page.keyboard.type(" with @grace");
  await expect(page.getByRole("listbox", { name: "Erwähnungen" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-node=callout] [data-node=mention]")).toHaveText("@Grace Hopper");

  // Selected text shows the toolbar; Comment opens the comment box, a sent comment marks its text,
  // and a click on the text opens its thread.
  await text.locator("[data-node=callout] p").click({ position: { x: 2, y: 8 } });
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowRight");
  const toolbar = page.getByRole("toolbar", { name: "Formatierung" });
  await toolbar.getByRole("button", { name: "Fett" }).click();
  await expect(text.locator("[data-node=callout] strong")).toHaveText("Ship");
  await toolbar.getByRole("button", { name: "Kommentieren" }).click();
  await page.keyboard.type("Which Friday?");
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-comment]")).toHaveText("Ship");
  await text.locator("[data-comment]").click();
  await expect(page.getByRole("dialog", { name: "Kommentare" }).getByRole("article")).toHaveText([/Which Friday\?/]);
});

test("channel box guide: send, format, mentions, link, edit", async ({ page }) => {
  const box = await lastStep(page, "slack-composer", "Message #general");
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

test("issue guide: quotes, code, toolbar, keys, @, comment", async ({ page }) => {
  const text = await lastStep(page, "linear-issue", "Issue description");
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

test("prompt box guide: send, stop, /, long paste, code", async ({ page }) => {
  const box = await lastStep(page, "chatgpt-composer", "Ask anything");
  await box.click();

  // `/` lists the tools; a pick turns one on as a pill.
  await page.keyboard.type("/dee");
  await expect(page.getByRole("listbox", { name: "Tools" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Deep research" })).toBeVisible();
  await expect(box).toHaveText("");

  // ``` and Shift+Enter: a code block; Enter sends, and the reply streams in with Stop in Send's place.
  await page.keyboard.type("```");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("git branch");
  await expect(box.locator("pre")).toHaveText("git branch");
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot=message][data-variant=bubble] pre code").last()).toHaveText("git branch");
  const stop = page.getByRole("button", { name: "Stop" });
  await expect(stop).toBeVisible();
  await stop.click();
  await expect(stop).toBeHidden();

  // A paste of 10,000 characters is a file in the tray, not text.
  await box.click();
  await box.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "line\n".repeat(2500));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole("listitem", { name: "line" }).last()).toContainText("2,500 lines");
  await expect(box).toHaveText("");
});

test("assistant box guide: marks, code, skills, paste, dock", async ({ page }) => {
  const box = await lastStep(page, "claude-composer", "How can I help you today?");
  await box.click();

  // `**bold**` is bold, its asterisks shown while the caret is in it; ⌘B does nothing.
  await page.keyboard.type("plan **this week**");
  await expect(box.locator("strong")).toContainText("this week");
  await expect(box).toContainText("**");
  await page.keyboard.type(" for ");
  await expect(box).not.toContainText("**");
  await page.keyboard.press("ControlOrMeta+b");
  await page.keyboard.type("us");
  await expect(box.locator("strong")).toHaveCount(1);

  // `/` lists commands and skills; a skill goes in as one unit.
  await page.keyboard.type(" with /xl");
  await expect(page.getByRole("listbox", { name: "Commands" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(box.locator("[data-node=mention]")).toHaveText("/xlsx");

  // A long paste is a card in the tray.
  await box.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "row\n".repeat(1250));
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.getByRole("listitem", { name: "row" }).last()).toContainText("1,250 lines");

  // ``` and a space start a code block, with a line after it.
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("``` ");
  await expect(box.locator("pre")).toHaveCount(1);
  await expect(box.locator("pre + p")).toHaveCount(1);

  // Enter sends; the reply streams with Stop, and the box docks under the conversation.
  await page.keyboard.press("Enter");
  await expect(page.locator("[data-slot=message][data-variant=bubble]").last()).toContainText("this week");
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  await expect(page.locator("[data-slot=message-composer]").last()).toHaveAttribute("data-docked", "");
  await expect(page.getByRole("button", { name: "Stop" })).toBeHidden();
  await expect(page.locator("[data-slot=message]:not([data-variant=bubble])").last()).toContainText("ship it");
});
