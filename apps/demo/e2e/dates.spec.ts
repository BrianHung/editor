import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { docEnd } from "./keys";
import { positioned } from "./position";

// A Wednesday, the day the page thinks it is.
const NOW = new Date(2026, 11, 9, 10, 0);

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.setFixedTime(NOW);
  await page.goto("/examples/page-editor/");
  const editor = page.getByLabel("Page text", { exact: true });
  await expect(editor).toBeVisible();
  await editor.locator("p").last().click();
  await page.keyboard.press(docEnd);
  return { editor, errors };
}

const picker = (page: Page) => page.getByRole("dialog", { name: "Date" });

test("@ lists days; a picked one shows relative to today", async ({ page }) => {
  const { editor, errors } = await open(page);
  await page.keyboard.type("Due @");
  const menu = page.getByRole("listbox", { name: "Mentions" });
  // Days first, before the page's people and pages.
  await expect(menu.getByRole("group", { name: "Date" }).getByRole("option")).toHaveText([/^Today/, /^Tomorrow/]);
  await page.keyboard.type("next fri");
  // In the page's locale (en-US): next week's Friday, by its weekday and day.
  await expect(menu.getByRole("option")).toHaveText([/^Friday, Dec 18/]);
  await page.keyboard.press("Enter");
  const mention = editor.locator('[data-node=mention][data-kind="date"]');
  await expect(mention).toHaveText("@Dec 18");
  await expect(mention.locator("time")).toHaveAttribute("datetime", "2026-12-18");
  await page.keyboard.type("or @tom");
  await page.keyboard.press("Enter");
  await expect(mention).toHaveText(["@Dec 18", "@Tomorrow"]);
  expect(errors).toEqual([]);
});

test("/date inserts today and opens its picker", async ({ page }) => {
  // /date puts today in and opens the picker on it; a day picked moves it, and focus comes back to the text
  const { editor, errors } = await open(page);
  await page.keyboard.type("Ship on /date");
  await expect(page.getByRole("listbox", { name: "Blocks" }).getByRole("option", { name: /^Date/ })).toBeVisible();
  await page.keyboard.press("Enter");
  const mention = editor.locator('[data-node=mention][data-kind="date"]');
  await expect(mention).toHaveText("@Today");
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).locator('[data-slot="date-picker-value"]')).toHaveText("December 9, 2026");
  // Its box sits beside the mention, never over it: under it, or above it where there is more room.
  const box = await positioned(picker(page));
  const chip = await mention.boundingBox();
  const top = chip?.y ?? 0;
  const bottom = top + (chip?.height ?? 0);
  expect(box.y >= bottom - 1 || box.y + box.height <= top + 1).toBe(true);
  await picker(page)
    .getByRole("button", { name: /December 24/ })
    .click();
  await expect(picker(page)).toBeHidden();
  await expect(mention).toHaveText("@Dec 24");
  await expect(editor).toBeFocused();
  await page.keyboard.type("!");
  await expect(editor.locator("p").last()).toHaveText("Ship on @Dec 24 !");
  expect(errors).toEqual([]);
});

test("date picker keys move days; Enter picks, Escape reverts", async ({ page }) => {
  // a click opens a date's picker, the keys move between days, Enter picks and Escape leaves it as it was
  const { editor } = await open(page);
  await page.keyboard.type("@tomorrow");
  await page.keyboard.press("Enter");
  const mention = editor.locator('[data-node=mention][data-kind="date"]');
  await expect(mention).toHaveText("@Tomorrow");
  await mention.click();
  await expect(picker(page)).toBeVisible();
  await expect(picker(page).getByRole("button", { name: /December 10/ })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(mention).toHaveText("@Dec 11");
  await mention.click();
  await expect(picker(page)).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(picker(page)).toBeHidden();
  await expect(mention).toHaveText("@Dec 11");
  await expect(editor).toBeFocused();
});

test("Alt+↓ opens a date's picker; the chip says if open", async ({ page }) => {
  // Alt+↓ beside a date opens its picker; the chip says it has one and whether it is open
  const { editor } = await open(page);
  await page.keyboard.type("@tomorrow");
  await page.keyboard.press("Enter");
  const mention = editor.locator('[data-node=mention][data-kind="date"]');
  await expect(mention).toHaveAttribute("aria-haspopup", "dialog");
  await expect(mention).toHaveAttribute("aria-expanded", "false");
  // The cursor is after its space: step back beside it.
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Alt+ArrowDown");
  await expect(picker(page)).toBeVisible();
  await expect(mention).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(picker(page)).toBeHidden();
  await expect(mention).toHaveAttribute("aria-expanded", "false");
  await expect(editor).toBeFocused();
});

test.describe("ranges, times and time zones", () => {
  // The reader is in Los Angeles; the page thinks it is 10:00 there on Wednesday, December 9.
  test.use({ timezoneId: "America/Los_Angeles" });
  const MORNING = new Date("2026-12-09T10:00:00-08:00");

  async function openAt(page: Page, now: Date, install = false) {
    if (install) await page.clock.install({ time: now });
    else await page.clock.setFixedTime(now);
    await page.goto("/examples/page-editor/");
    const editor = page.getByLabel("Page text", { exact: true });
    await expect(editor).toBeVisible();
    await editor.locator("p").last().click();
    await page.keyboard.press(docEnd);
    return editor;
  }

  test("End date and Include time work from the keyboard", async ({ page }) => {
    // End date and Include time from the keyboard; a time field moves the range, the calendar picks its end, all shown relative to today
    const editor = await openAt(page, MORNING);
    await page.keyboard.type("Ship /date");
    await page.keyboard.press("Enter");
    const mention = editor.locator('[data-node=mention][data-kind="date"]');
    await expect(picker(page).getByRole("button", { name: /December 9/ })).toBeFocused();

    const end = picker(page).getByRole("switch", { name: "End date" });
    const time = picker(page).getByRole("switch", { name: "Include time" });
    await page.keyboard.press("Tab");
    await expect(end).toBeFocused();
    await page.keyboard.press("Space");
    await expect(end).toHaveAttribute("aria-checked", "true");
    await expect(mention).toHaveText("@Today → Today");
    await page.keyboard.press("Tab");
    await expect(time).toBeFocused();
    await page.keyboard.press("Space");
    // Focus stays on the switch as the picker grows a time field.
    await expect(time).toBeFocused();
    await expect(mention).toHaveText("@Today 9:00 AM → 10:00 AM");

    // A new start takes the end with it.
    await picker(page).getByLabel("Start time").fill("15:00");
    await expect(mention).toHaveText("@Today 3:00 PM → 4:00 PM");
    await picker(page)
      .getByRole("button", { name: /December 12/ })
      .click();
    await expect(mention).toHaveText("@Today 3:00 PM → Dec 12 4:00 PM");
    await expect(mention.locator("time").first()).toHaveAttribute("datetime", "2026-12-09T15:00-08:00");
    await expect(mention.locator("time").nth(1)).toHaveAttribute("datetime", "2026-12-12T16:00-08:00");
    await expect(picker(page)).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(picker(page)).toBeHidden();
    await expect(editor).toBeFocused();
    await expect(mention).toHaveAttribute("aria-expanded", "false");
    // It keeps the range as ISO 8601, at the offset it was written with.
    await expect(mention).toHaveAttribute("data-id", "2026-12-09T15:00-08:00/2026-12-12T16:00-08:00");
  });

  test("a time zone keeps its clock; a format writes its way", async ({ page }) => {
    // a time zone keeps the clock time there and names it; a format writes the days its way
    const editor = await openAt(page, MORNING);
    await page.keyboard.type("Call /date");
    await page.keyboard.press("Enter");
    const mention = editor.locator('[data-node=mention][data-kind="date"]');
    await picker(page).getByRole("switch", { name: "Include time" }).click();
    await picker(page).getByLabel("Time", { exact: true }).fill("15:00");
    await expect(mention).toHaveText("@Today 3:00 PM");

    const zone = picker(page).getByRole("combobox", { name: "Time zone" });
    await zone.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("option", { name: "Asia/Tokyo" }).click();
    // 3:00 PM in Tokyo, named; still today where the reader is.
    await expect(mention).toHaveText("@Today 3:00 PM GMT+9");
    await expect(mention.locator("time")).toHaveAttribute("datetime", "2026-12-09T15:00+09:00");
    await expect(picker(page)).toBeVisible();

    const format = picker(page).getByRole("combobox", { name: "Date format" });
    await format.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("option", { name: "Full date" }).click();
    await expect(mention).toHaveText("@December 9, 2026 3:00 PM GMT+9");
    await expect(picker(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(picker(page)).toBeHidden();
  });

  test("relative words roll over at midnight", async ({ page }) => {
    // relative words change at midnight: tomorrow's times become today's, today becomes yesterday
    const editor = await openAt(page, new Date("2026-12-09T23:59:00-08:00"), true);
    await page.keyboard.type("Today @today");
    await page.keyboard.press("Enter");
    await page.keyboard.type("then @tomorrow");
    await page.keyboard.press("Enter");
    const [today, tomorrow] = [editor.locator('[data-kind="date"]').first(), editor.locator('[data-kind="date"]').nth(1)];
    await tomorrow.click();
    await picker(page).getByRole("switch", { name: "Include time" }).click();
    await picker(page).getByRole("switch", { name: "End date" }).click();
    await expect(tomorrow).toHaveText("@Tomorrow 9:00 AM → 10:00 AM");
    await page.keyboard.press("Escape");
    // A late start whose end is after midnight.
    await page.keyboard.press(docEnd);
    await page.keyboard.type(" and /date");
    await page.keyboard.press("Enter");
    const late = editor.locator('[data-kind="date"]').nth(2);
    await picker(page).getByRole("switch", { name: "Include time" }).click();
    await picker(page).getByLabel("Time", { exact: true }).fill("23:30");
    await picker(page).getByRole("switch", { name: "End date" }).click();
    await expect(late).toHaveText("@Today 11:30 PM → Tomorrow 12:30 AM");
    await page.keyboard.press("Escape");
    await expect(today).toHaveText("@Today");

    await page.clock.runFor(120_000);
    await expect(today).toHaveText("@Yesterday");
    await expect(tomorrow).toHaveText("@Today 9:00 AM → 10:00 AM");
    await expect(late).toHaveText("@Yesterday 11:30 PM → Today 12:30 AM");
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });

  test("phone: the date picker fits the screen", async ({ page }) => {
    await page.goto("/examples/date-picker/");
    const editor = page.getByLabel("Date picker demo");
    await editor.locator('[data-kind="date"]').nth(1).tap();
    await expect(picker(page)).toBeVisible();
    const box = await positioned(picker(page));
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    // A range: both ends, and the calendar picking them.
    await expect(picker(page).locator('[data-slot="date-picker-value"]')).toHaveCount(2);
    for (const name of ["End date", "Include time"]) await expect(picker(page).getByRole("switch", { name })).toBeInViewport();
    await expect(picker(page).getByRole("combobox", { name: "Date format" })).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  });
});
