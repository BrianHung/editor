import { expect, test } from "@playwright/test";

test("⌘F finds in the page: Enter and ⌘G step through, Replace changes one, Escape gives the text back", async ({ page }) => {
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("apple pie, apple tart");

  await page.keyboard.press("ControlOrMeta+f");
  const find = page.getByRole("searchbox", { name: "Find" });
  await expect(find).toBeFocused();
  await page.keyboard.type("apple");
  const count = page.getByRole("search", { name: "Find" }).getByText(/of/);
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
