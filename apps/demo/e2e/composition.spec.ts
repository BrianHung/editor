import { expect, test } from "@playwright/test";

// The parts of AutocompleteMenu, BlockHandle and PageEditor, arranged by the app.

test.beforeEach(async ({ page }) => {
  await page.goto("/examples/composition/");
});

test("slash menu parts work in the app's own popover", async ({ page }) => {
  // the slash menu's parts work in the app's own popover: its heading, the rows, picking one, and its empty state
  const text = page.getByLabel("Slash menu in a popover");
  await text.locator("p").last().click();
  await page.keyboard.type("/");
  const picker = page.getByRole("dialog", { name: "Block picker" });
  await expect(picker).toBeVisible();
  await expect(picker.getByText("Insert a block")).toBeVisible();
  const blocks = picker.getByRole("listbox", { name: "Blocks" });
  await expect(blocks.getByRole("option").first()).toBeVisible();
  // To the right of the query, where the app put it, rather than under it.
  const query = (await text.locator("[data-autocomplete-query]").boundingBox())!;
  const box = (await picker.boundingBox())!;
  expect(box.x).toBeGreaterThan(query.x + query.width);
  // Focus stays in the text, and the keys pick.
  await expect(text).toBeFocused();
  await page.keyboard.type("numb");
  await expect(blocks.getByRole("option")).toHaveText([/Numbered list/]);
  await page.keyboard.press("Enter");
  await expect(picker).toBeHidden();
  await expect(text.locator("ol")).toHaveCount(1);
  // Nothing matching keeps it open with the app's words, for two characters past the last match.
  await page.keyboard.type("/zz");
  await expect(picker.getByText("Nothing matches")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(picker).toBeHidden();
});

test("block handle parts take the app's own menu", async ({ page }) => {
  // the block handle's parts take the app's own menu, and leave out the + it didn't add
  const text = page.getByLabel("Block handle with its own menu");
  const options = page.getByRole("button", { name: "Block options" });
  await text.locator("h2").hover();
  await expect(options).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a block below" })).toHaveCount(0);
  await options.click();
  const menu = page.getByRole("menu", { name: "Block" });
  await expect(menu.getByRole("menuitem")).toHaveText(["Make plain text", "Duplicate", "Delete"]);
  await menu.getByRole("menuitem", { name: "Make plain text" }).click();
  await expect(menu).toBeHidden();
  await expect(text.locator("h2")).toHaveCount(0);
  await expect(text.locator("p")).toHaveCount(3);
  // The handle still drags and its menu acts on the block under the pointer.
  await text.locator("p").nth(1).hover();
  await options.click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(text.locator("p")).toHaveCount(4);
  await expect(text.locator("p").nth(2)).toHaveText((await text.locator("p").nth(1).textContent()) ?? "");
});

test("page parts let the app render its own title", async ({ page }) => {
  const title = page.getByRole("textbox", { name: "Title" });
  const text = page.getByLabel("Page text");
  // The title isn't in the document.
  await expect(text.locator("[data-node=title]")).toHaveCount(0);
  await title.fill("Roadmap");
  await expect(page.locator("[data-slot=page-title-status]")).toHaveText("The app saves the title as “Roadmap”.");
  // Enter goes on into the text, at its start.
  await title.press("Enter");
  await expect(text).toBeFocused();
  await page.keyboard.type("Now: ");
  await expect(text.locator("p").first()).toHaveText(/^Now: The title above/);
  // The page's own menus are there: / opens the slash menu.
  await text.locator("p").last().click();
  await page.keyboard.type("/");
  await expect(page.getByRole("listbox", { name: "Blocks" })).toBeVisible();
});
