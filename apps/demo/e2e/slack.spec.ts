import { expect, type Page, test } from "@playwright/test";
import { positioned } from "./position";

async function slackBox(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "Slack", exact: true }).click();
  const slack = page.getByRole("region", { name: "Slack" });
  const box = slack.getByLabel("Message #general");
  await box.click();
  return { slack, box };
}

test("Slack: menus open over the message box at the trigger, 17px left of it", async ({ page }) => {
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

test("Slack: Backspace after a mention turns it back into text and opens the menu on it", async ({ page }) => {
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

test("Slack: # mentions a channel; / at the start offers shortcuts", async ({ page }) => {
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

test("Slack: Shift+Enter continues a list and leaves the whole list from an empty item, nested or not; ## and ¶ make headings", async ({ page }) => {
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

  await slack.getByRole("button", { name: "Paragraph" }).click();
  const styles = page.getByRole("menu");
  await expect(styles.getByRole("menuitemradio", { name: "Medium heading" })).toHaveAttribute("aria-checked", "true");
  await styles.getByRole("menuitemradio", { name: "Big heading" }).click();
  await expect(box.locator("h1")).toHaveText("Plan");
  await expect(box).toBeFocused();
});

test("Slack: @ loads the members (with presence) and the notify-everyone mentions; a sent message keeps its mentions", async ({ page }) => {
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

test("Slack: buttons have Slack's tooltips, and the send button's menu schedules", async ({ page }) => {
  const { slack } = await slackBox(page);
  await slack.getByRole("button", { name: "Bold" }).hover();
  const tip = page.getByRole("tooltip");
  await expect(tip).toHaveText("Bold⌘B");
  await page.keyboard.type("later");
  await slack.getByRole("button", { name: "Schedule for later" }).click();
  const schedule = page.getByRole("menu");
  await expect(schedule.getByRole("menuitem")).toHaveText(["Tomorrow at 9:00 AM", "Monday at 9:00 AM", "Custom time"]);
});

test("Slack: a draft shows the drafts pencil, 34px wide and 4px left of send", async ({ page }) => {
  const { slack } = await slackBox(page);
  const drafts = slack.getByRole("button", { name: "Manage drafts" });
  await expect(drafts).toHaveCount(0);
  await page.keyboard.type("hi");
  const [d, s] = await Promise.all([drafts.boundingBox(), slack.getByRole("button", { name: "Send now" }).boundingBox()]);
  expect(d!.width).toBe(34);
  expect(s!.x - (d!.x + d!.width)).toBe(4);
});
