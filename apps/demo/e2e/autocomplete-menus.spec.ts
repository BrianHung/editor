import type { Page } from "@playwright/test";
import { expect, test } from "./test";
import { positioned } from "./position";

/** The cursor on a scene's empty last line: Notion's page, or a new line in Linear's description. */
async function atEnd(page: Page, scene: "Notion" | "Linear") {
  await page.goto("/");
  await page.getByRole("tab", { name: scene, exact: true }).click();
  const region = page.getByRole("region", { name: scene });
  if (scene === "Notion") {
    const text = region.getByLabel("Page text");
    await text.locator(":scope > p").last().click();
    return text;
  }
  const text = region.getByLabel("Issue description");
  await text.locator(":scope > p").first().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  return text;
}

const groups = (page: Page, menu: string) =>
  page
    .getByRole("listbox", { name: menu })
    .getByRole("group")
    .evaluateAll((els) => els.map((el) => el.querySelector("[data-slot=autocomplete-group-label]")?.textContent));

test("a / pick and the block menu log nothing", { tag: "@landing" }, async ({ page }) => {
  // A pick closes the menu inside its own dispatch, and the block menu's lists come and go as it
  // opens; nothing either does then may warn (React's flushSync in a lifecycle).
  const logged: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning" || message.type() === "error") logged.push(message.text());
  });
  await page.goto("/examples/page-editor/");
  const text = page.getByLabel("Page text").first();
  await text.locator(":scope > p").last().click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/heading 2");
  await expect(page.getByRole("listbox", { name: "Blocks" })).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("listbox", { name: "Blocks" })).toBeHidden();
  await page.keyboard.type("Picked");
  await expect(text.locator("h2", { hasText: "Picked" })).toBeVisible();
  await text.locator(":scope > p").first().hover();
  await page.getByRole("button", { name: "Block options" }).first().click();
  const menu = page.locator("[data-menu=block]");
  await expect(menu).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  expect(logged).toEqual([]);
});

test("/ before text opens the menu without a hint", { tag: "@landing" }, async ({ page }) => {
  await page.goto("/examples/page-editor/");
  const line = page.getByLabel("Page text").first().locator(":scope > p").first();
  const before = (await line.textContent()) ?? "";
  await line.click({ position: { x: 1, y: 4 } });
  await page.keyboard.press("Home");
  await page.keyboard.type("/");
  await expect(page.getByRole("listbox", { name: "Blocks" })).toBeVisible();
  await expect(line.locator(".autocomplete-placeholder")).toHaveCount(0);
  await expect(line).toHaveText(`/${before}`);
});

test("query chip: the hint follows the /, one line stays put", async ({ page }) => {
  await page.goto("/examples/page-editor/");
  const line = page.getByLabel("Page text").first().locator(":scope > p").last();
  await line.click();
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await page.keyboard.type("/");
  const query = (await page.locator("[data-autocomplete-query]").boundingBox())!;
  const hint = (await page.locator(".autocomplete-placeholder").boundingBox())!;
  expect(hint.x).toBeCloseTo(query.x + query.width, 0);

  await page.goto("/examples/message-composer/");
  const text = page.getByRole("textbox", { name: "Type / or @" });
  await text.click();
  await page.keyboard.type("Hi @");
  await expect(text.locator("[data-autocomplete-query]")).toBeVisible();
  expect(await text.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
});

test("page / menu: Suggested, then Basic blocks with Markdown", async ({ page }) => {
  // Notion's / menu: Suggested, then Basic blocks in Notion's order, each with its Markdown
  await atEnd(page, "Notion");
  await page.keyboard.type("/");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect.poll(() => groups(page, "Blocks")).toEqual(["Suggested", "Basic blocks", "Media", "Advanced blocks", "Inline"]);
  const basic = menu.getByRole("group", { name: "Basic blocks" }).getByRole("option");
  await expect(basic.nth(0)).toHaveText("Text");
  await expect(basic.nth(1)).toHaveText("Heading 1#");
  await expect(basic.nth(4)).toHaveText("Heading 4####");
  await expect(basic.nth(5)).toHaveText("Bulleted list-");
  // Typing leaves Suggested out, and ranks every match in one section.
  await page.keyboard.type("head");
  await expect.poll(() => groups(page, "Blocks")).toEqual(["Filtered results"]);
});

test("page / menu on text: best insert, best Turn into, rest", async ({ page }) => {
  // Notion's / menu on a line with text: the best insert, then the best Turn into, then the rest
  await atEnd(page, "Notion");
  await page.keyboard.type("Plan /head");
  const options = page.getByRole("listbox", { name: "Blocks" }).getByRole("option");
  await expect(options.nth(0)).toHaveText(/^Heading 1(?! · )/);
  await expect(options.nth(1)).toHaveText(/^Heading 1 · Turn into/);
  await expect(options.nth(2)).toHaveText(/^Heading 2(?! · )/);
  // The other Turn intos come after every insert, and "· Turn into" is muted, as Notion's.
  const texts = await options.allTextContents();
  const turns = texts.map((text, i) => (text.includes("· Turn into") ? i : -1)).filter((i) => i > 1);
  const inserts = texts.map((text, i) => (text.includes("· Turn into") || text.startsWith("Close menu") ? -1 : i)).filter((i) => i >= 0);
  expect(turns.length).toBeGreaterThan(0);
  expect(Math.min(...turns)).toBeGreaterThan(Math.max(...inserts));
  const label = options.nth(1).locator("[data-slot=autocomplete-label]");
  const action = options.nth(1).getByText("· Turn into");
  expect(await action.evaluate((el) => getComputedStyle(el).color)).not.toBe(await label.evaluate((el) => getComputedStyle(el).color));
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("region", { name: "Notion" }).getByLabel("Page text").locator(":scope > h1").last()).toHaveText("Plan");
});

test("page / menu on text lists each row once as you type", async ({ page }) => {
  await atEnd(page, "Notion");
  await page.keyboard.type("Plan /");
  const options = page.getByRole("listbox", { name: "Blocks" }).getByRole("option");
  for (const key of "head") {
    await page.keyboard.type(key);
    await expect(options.first()).toBeVisible();
  }
  await expect(options.first()).toHaveText(/^Heading 1(?! · )/);
  const rows = await options.evaluateAll((els) => els.map((el) => ({ id: el.id, text: el.textContent })));
  expect(new Set(rows.map((row) => row.text)).size).toBe(rows.length);
  expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
  // A Turn into row shows neither Markdown nor keys, as Notion's has none.
  await expect(options.filter({ hasText: "Heading 2 · Turn into" }).locator("[data-slot=slash-menu-markdown], [data-slot=slash-menu-shortcut]")).toHaveCount(0);
});

test("page preview waits for a move, then follows the row", async ({ page }) => {
  // Notion's preview waits for the first move through the rows, then follows the highlighted block beside its row
  await atEnd(page, "Notion");
  await page.keyboard.type("/");
  const preview = page.locator("[data-slot=autocomplete-menu-preview]");
  await expect(page.getByRole("listbox", { name: "Blocks" })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(preview).toHaveCount(0);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await expect(preview).toContainText("Track tasks with a to-do list.");
  await page.keyboard.press("ArrowDown");
  await expect(preview).toContainText("Medium section heading.");
  const card = await positioned(preview);
  const row = await positioned(page.getByRole("listbox", { name: "Blocks" }).locator("[data-highlighted]"));
  expect(card.y + card.height / 2).toBeCloseTo(row.y + row.height / 2, 0);
});

test("page @ menu shows placeholder rows while pages load", async ({ page }) => {
  // Notion's @ menu shows placeholder rows in Link to page while pages load, then the pages
  await atEnd(page, "Notion");
  await page.keyboard.type("@");
  // Named for all it holds, dates and pages beside people.
  const menu = page.getByRole("listbox", { name: "Mentions" });
  // People and dates answer at once; pages come from a slow search.
  await expect(menu.getByRole("option", { name: "Ada Lovelace" })).toBeVisible();
  const pages = menu.getByRole("group", { name: "Link to page" });
  await expect(pages.locator("[data-slot=autocomplete-row-skeleton]")).toBeVisible();
  await expect(pages.getByRole("option", { name: "Roadmap" })).toBeVisible();
  await expect(pages.locator("[data-slot=autocomplete-row-skeleton]")).toHaveCount(0);
  expect(await groups(page, "Mentions")).toEqual(["Date", "People", "Link to page", "New page"]);
});

test("page @ menu drops a search the query has passed", async ({ page }) => {
  await atEnd(page, "Notion");
  await page.keyboard.type("@m");
  // Before "m" answers, the query changes: its answer, whenever it comes, never shows.
  await page.keyboard.press("Backspace");
  await page.keyboard.type("q3");
  const pages = page.getByRole("listbox", { name: "Mentions" }).getByRole("group", { name: "Link to page" }).getByRole("option");
  await expect(pages).toHaveText([/Q3 retro/]);
  await page.waitForTimeout(400);
  await expect(pages).toHaveText([/Q3 retro/]);
});

test("Escape closes the menu and won't reopen for the word", async ({ page }) => {
  const text = await atEnd(page, "Notion");
  await page.keyboard.type("/he");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  await page.keyboard.type("a");
  await expect(menu).toBeHidden();
  await expect(text.locator(":scope > p").last()).toHaveText("/hea");
  await expect(text).toBeFocused();
});

test("issue @ menu finds issues by identifier", async ({ page }) => {
  // Linear's @ menu finds issues by identifier, each with its status, identifier and title
  await atEnd(page, "Linear");
  await page.keyboard.type("@eng-1");
  const issues = page.getByRole("listbox", { name: "People" }).getByRole("group", { name: "Issues" }).getByRole("option");
  await expect(issues.first()).toHaveText("ENG-123Menus open at the caret");
  await expect(issues.first().locator("svg")).toBeVisible();
  await page.keyboard.press("Enter");
  const mention = page.getByRole("region", { name: "Linear" }).getByLabel("Issue description").locator("[data-node=mention][data-kind=issue]");
  // Linear's pill: the status, the identifier, the title.
  await expect(mention).toHaveText("ENG-123 Menus open at the caret");
  await expect(mention.locator("[data-slot=mention-icon] svg")).toBeVisible();
  await expect(mention).toHaveAttribute("data-status", "progress");
});

test("issue / menu: grouped rows, each with its Markdown", async ({ page }) => {
  // Linear's / menu: groups split by lines, no headings, each row ending with its Markdown
  await atEnd(page, "Linear");
  await page.keyboard.type("/");
  const menu = page.getByRole("listbox", { name: "Blocks" });
  // Headings, lists, media, blocks.
  await expect(menu.locator("[data-slot=autocomplete-menu-separator]")).toHaveCount(3);
  await expect(menu.getByText("Headings", { exact: true })).toBeHidden();
  await expect(menu.getByRole("option", { name: "Heading 1" }).locator("[data-slot=slash-menu-markdown]")).toHaveText("#");
  await expect(menu.getByRole("option", { name: "Blockquote" }).locator("[data-slot=slash-menu-markdown]")).toHaveText(">");
});

test("one @ menu lists people, pages and issues", async ({ page }) => {
  // Mentions: one @ menu lists people, pages and issues under headings; each picks into its own chip
  await page.goto("/examples/mention-menu/");
  const text = page.getByLabel("Mentions demo");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("@");
  await expect.poll(() => groups(page, "Mentions")).toEqual(["Date", "People", "Pages", "Issues"]);
  await page.keyboard.type("eng-1");
  await expect(page.getByRole("listbox", { name: "Mentions" }).getByRole("option")).toHaveText([
    "ENG-123Menus open at the caret",
    "ENG-131Keyboard focus stays in the text",
  ]);
  await page.keyboard.press("Enter");
  await page.keyboard.type("on @road");
  await page.keyboard.press("Enter");
  await expect(text.locator("[data-node=mention]")).toHaveText(["ENG-123 Menus open at the caret", "🗺️Roadmap"]);
  expect(await text.locator("[data-node=mention]").evaluateAll((els) => els.map((el) => el.getAttribute("data-kind")))).toEqual(["issue", "page"]);
});

test("Gallery: the Slash menu card shows its menu open on load", async ({ page }) => {
  await page.goto("/gallery/#notion");
  await page
    .locator("[data-slot=card]")
    .filter({ has: page.getByRole("heading", { name: "Slash menu" }) })
    .scrollIntoViewIfNeeded();
  await expect(page.locator("[data-menu=blocks]")).toBeVisible();
});

test.describe("dark", () => {
  test.use({ colorScheme: "dark" });

  test("page preview draws in the page's dark colors", async ({ page }) => {
    // Notion's preview draws its sample in the page's dark colors, as Notion's dark previews are
    await atEnd(page, "Notion");
    await page.keyboard.type("/");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    const sample = page.locator("[data-slot=autocomplete-menu-preview] [class*='h-[100px]']");
    await expect(sample).toHaveCSS("background-color", "rgb(25, 25, 25)");
  });
});
