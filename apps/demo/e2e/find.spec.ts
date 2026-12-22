import { expect, test } from "@playwright/test";
import { positioned } from "./position";

test("⌘F finds, steps, replaces and returns focus", { tag: "@landing" }, async ({ page }) => {
  // ⌘F finds in the page: Enter and ⌘G step through, Replace changes one, Escape gives the text back
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("apple pie, apple tart");

  await page.keyboard.press("ControlOrMeta+f");
  const find = page.getByRole("searchbox", { name: "Find" });
  await expect(find).toBeFocused();
  await page.keyboard.type("apple");
  const count = page.getByRole("search", { name: "Find" }).locator("[data-slot=find-count]"); // not the live region, which says it after a pause
  await expect(count).toHaveText(/^1 of \d+$/);
  const total = Number((await count.textContent())!.split(" of ")[1]);
  await page.keyboard.press("Enter");
  await expect(count).toHaveText(`2 of ${total}`);
  await page.keyboard.press("Shift+Enter");
  await expect(count).toHaveText(`1 of ${total}`);

  await page.getByRole("textbox", { name: "Replace" }).fill("pear");
  await page.getByRole("button", { name: "Replace", exact: true }).click();
  await expect(count).toHaveText(new RegExp(` of ${total - 1}$`));

  await find.focus();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("search", { name: "Find" })).toHaveCount(0);
  await expect(text).toBeFocused();
});

test("F6 moves focus between text and the find bar", async ({ page }) => {
  // F6 moves focus between the text and the open find bar, as between landmarks; Escape there closes it and the text has focus again
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  // Closed, F6 is not the find bar's: the browser's own, which in Firefox takes focus out of the text.
  await page.keyboard.press("F6");
  await expect(page.getByRole("search", { name: "Find" })).toHaveCount(0);
  await text.locator(":scope > p").last().click();

  await page.keyboard.press("ControlOrMeta+f");
  await page.keyboard.type("the");
  const find = page.getByRole("searchbox", { name: "Find" });
  await text.locator(":scope > p").first().click();
  await expect(text).toBeFocused();
  await page.keyboard.press("F6");
  await expect(find).toBeFocused();
  await page.keyboard.press("F6");
  await expect(text).toBeFocused();
  await page.keyboard.press("F6");
  await expect(find).toBeFocused();
  await expect(find).toHaveValue("the");

  await page.keyboard.press("Escape");
  await expect(page.getByRole("search", { name: "Find" })).toHaveCount(0);
  await expect(text).toBeFocused();
});

test("the page find bar sits clear of matches it reveals", async ({ page }) => {
  // Notion's find bar sits 16px in from the frame's top right; ⌘G from the text brings each match into view below it, with no toolbar over it
  await page.goto("/");
  const scene = page.getByRole("region", { name: "Notion" });
  const text = scene.getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.press("End");
  for (let i = 0; i <= 30; i++) {
    await page.keyboard.press("Enter");
    // Typed: Playwright's Firefox inserts text as a composition whose DOM change it reports to the
    // page only after the composition ends, so the editor never reads it.
    await page.keyboard.type(i % 15 ? `line ${i}` : `kiwi ${i}`);
  }
  await page.keyboard.press("ControlOrMeta+f");
  await page.keyboard.type("kiwi");
  const bar = page.getByRole("dialog", { name: "Find and replace" });
  const count = page.getByRole("search", { name: "Find" }).locator("[data-slot=find-count]"); // not the live region, which says it after a pause
  const frame = await text.evaluate((el) => {
    let at = el.parentElement;
    while (at && !/auto|scroll/.test(getComputedStyle(at).overflowY)) at = at.parentElement;
    const r = at!.getBoundingClientRect();
    return { top: r.top, right: r.right, bottom: r.bottom };
  });
  const b = await positioned(bar);
  expect([Math.round(b.y - frame.top), Math.round(frame.right - b.x - b.width)]).toEqual([16, 16]);

  // Into the text, on the first match: from there, the keys step on.
  const match = page.locator(".ProseMirror-active-search-match");
  await match.click();
  const steps: [string, string][] = [
    ["ControlOrMeta+g", "2 of 3"],
    ["ControlOrMeta+g", "3 of 3"],
    ["ControlOrMeta+g", "1 of 3"],
    ["Shift+ControlOrMeta+g", "3 of 3"],
  ];
  for (const [key, step] of steps) {
    await page.keyboard.press(key);
    await expect(count).toHaveText(step);
    await expect(text).toBeFocused();
    const m = (await match.boundingBox())!;
    expect(m.y).toBeGreaterThanOrEqual(b.y + b.height);
    expect(m.y + m.height).toBeLessThanOrEqual(frame.bottom);
    await expect(page.locator("[data-slot=bubble-menu]")).toHaveCount(0);
  }
});
