import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { lineEnd } from "./keys";
import { positioned } from "./position";

async function slackBox(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Slack", exact: true }).click();
  const slack = page.getByRole("region", { name: "Slack" });
  const box = slack.getByLabel("Message #general");
  await box.click();
  return { slack, box };
}

test("message box: menus open 17px left of the trigger", { tag: "@landing" }, async ({ page }) => {
  const { box } = await slackBox(page);
  await page.keyboard.type("hi @");
  const menu = page.getByRole("listbox", { name: "People" });
  await expect(menu).toBeVisible();
  const text = (await box.boundingBox())!;
  const glyph = await box.evaluate((el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode() as Text | null; t; t = walk.nextNode() as Text | null) {
      const i = t.data.indexOf("@");
      if (i < 0) continue;
      const range = document.createRange();
      range.setStart(t, i);
      range.setEnd(t, i + 1);
      return range.getBoundingClientRect().x;
    }
    return Number.NaN;
  });
  // As measured in Slack: the left edge 17px left of the `@`, the bottom 3px into the text's top padding.
  const near = (value: number, target: number) => Math.abs(value - target) <= 1;
  const at = await positioned(menu);
  expect([near(at.x - glyph, -17), near(at.y + at.height - text.y, 3)]).toEqual([true, true]);
});

test("message box: Backspace after a mention unmentions it", async ({ page }) => {
  // Slack: Backspace after a mention turns it back into text and opens the menu on it
  const { box } = await slackBox(page);
  const menu = page.getByRole("listbox", { name: "People" });
  await page.keyboard.type("@gra");
  // The members load with the box; until a list shows, Enter is the text's and sends the message.
  await expect(menu.getByRole("option")).toHaveText([/Grace Hopper/]);
  await page.keyboard.press("Enter");
  await expect(box.locator("[data-node=mention]")).toHaveText("@Grace Hopper");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(box.locator("[data-node=mention]")).toHaveCount(0);
  await expect(box).toHaveText("@Grace Hoppe");
  await expect(menu.getByRole("option")).toHaveText([/Grace Hopper/]);
  await page.keyboard.press("Enter");
  await expect(box.locator("[data-node=mention]")).toHaveText("@Grace Hopper");
});

test("message box: # mentions a channel; / shortcuts", async ({ page }) => {
  const { box } = await slackBox(page);
  await page.keyboard.type("see #gen");
  await expect(page.getByRole("listbox", { name: "Channels" }).getByRole("option")).toHaveText([/general/]);
  await page.keyboard.press("Enter");
  await expect(box.locator('[data-node=mention][data-kind="channel"]')).toHaveText("#general");

  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("/rem");
  const shortcuts = page.getByRole("listbox", { name: "Shortcuts" });
  await expect(shortcuts.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(box).toHaveText("/remind ");
  // Past the start, a slash is text.
  await page.keyboard.type("me /");
  await expect(shortcuts).toHaveCount(0);
});

test("message box: Shift+Enter lists; ## and ¶ headings", async ({ page }) => {
  // Slack: Shift+Enter continues a list and leaves the whole list from an empty item, nested or not; ## and ¶ make headings
  const { slack, box } = await slackBox(page);
  await page.keyboard.type("- one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("two");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await expect(box.locator("li")).toHaveText(["onetwo", "two"]);
  await expect(box.locator(":scope > p")).toHaveCount(1);
  await page.keyboard.type("## Plan");
  await expect(box.locator("h2")).toHaveText("Plan");

  await slack.getByRole("button", { name: "Text style: Medium heading", exact: true }).click();
  const styles = page.getByRole("menu");
  await expect(styles.getByRole("menuitemradio", { name: "Medium heading" })).toHaveAttribute("aria-checked", "true");
  await styles.getByRole("menuitemradio", { name: "Big heading" }).click();
  await expect(box.locator("h1")).toHaveText("Plan");
  await expect(box).toBeFocused();
});

test("message box: @ loads members and group mentions", async ({ page }) => {
  // Slack: @ loads the members (with presence) and the notify-everyone mentions; a sent message keeps its mentions
  const { slack, box } = await slackBox(page);
  await page.keyboard.type("hi @");
  const menu = page.getByRole("listbox", { name: "People" });
  // The list loads, people first.
  await expect(menu.getByRole("option").first()).toContainText("Ada Lovelace (you)");
  await expect(menu.getByRole("option", { name: /Alan Turing/ }).getByRole("img", { name: "Away" })).toBeVisible();
  await expect(menu.getByRole("option", { name: /^@here/ })).toBeVisible();
  await page.keyboard.type("her");
  await expect(menu.getByRole("option").first()).toContainText("@here");
  await page.keyboard.press("Enter");
  await expect(box.locator('[data-node=mention][data-kind="broadcast"]')).toHaveText("@here");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  const sent = slack.locator('[data-slot="message-text"]').last();
  await expect(sent.locator('[data-node=mention][data-kind="broadcast"]')).toHaveText("@here");
});

test("message box: formatting, tooltips, links and send", async ({ page }) => {
  // Slack: *bold* is bold and unfolds the formatting; each tooltip names the key that runs it; ⌘⇧U links; the clock schedules and the arrow sends
  const { slack, box } = await slackBox(page);
  await expect(slack.getByRole("button", { name: "Show formatting" })).toHaveAttribute("aria-expanded", "false");
  await expect(slack.getByRole("button", { name: "Bold" })).toHaveCount(0);
  await page.keyboard.type("ship *today* see docs");
  await expect(box.locator("strong")).toHaveText("today");
  await expect(box.locator("em")).toHaveCount(0);
  await expect(slack.getByRole("button", { name: "Hide formatting" })).toHaveAttribute("aria-expanded", "true");

  // The tooltip's keys are the binding's, which the scene moved from ⌘⇧S to ⌘⇧X.
  const strike = slack.getByRole("button", { name: "Strikethrough" });
  await expect(strike).toHaveAttribute("aria-keyshortcuts", process.platform === "darwin" ? "Meta+Shift+X" : "Control+Shift+X");
  await strike.hover();
  await expect(page.locator("[data-slot=editor-tooltip]")).toHaveText(process.platform === "darwin" ? "Strikethrough⌘ShiftX" : "StrikethroughCtrlShiftX");

  await box.click();
  await page.keyboard.press(lineEnd);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowLeft");
  // ⌘⇧U opens Slack's "Add link" dialog, the selected text in it; its header's × closes it, as Slack's.
  await page.keyboard.press("ControlOrMeta+Shift+u");
  const dialog = page.getByRole("dialog", { name: "Add link" });
  await dialog.getByRole("button", { name: "Close" }).click();
  await expect(dialog).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+Shift+u");
  await expect(dialog.getByRole("textbox", { name: "Text" })).toHaveValue("docs");
  const field = dialog.getByRole("textbox", { name: "Link" });
  await expect(field).toBeFocused();
  await field.fill("example.com");
  await page.keyboard.press("Enter");
  await expect(box.locator('a[href="https://example.com"]')).toHaveText("docs");

  await slack.getByRole("button", { name: "Schedule for later" }).click();
  await expect(page.getByRole("menu").getByRole("menuitem")).toHaveText(["Tomorrow at 9:00 AM", "Monday at 9:00 AM", "Custom time"]);
  await page.keyboard.press("Escape");
  await slack.getByRole("button", { name: "Send now" }).click();
  const sent = slack.locator('[data-slot="message-text"]').last();
  await expect(sent.locator("strong")).toHaveText("today");
  await expect(sent.locator('a[href="https://example.com"]')).toHaveText("docs");
  await expect(slack.getByRole("button", { name: "Schedule for later" })).toHaveCount(0);
});
