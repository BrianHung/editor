import { expect, test } from "@playwright/test";
import { lineEnd } from "./keys";

test("⌘/ opens the block menu's search; Escape returns", async ({ page }) => {
  // ⌘/ opens the block's menu on its search; typing filters; an action keeps the text focused; Escape goes back
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("first");
  await page.keyboard.press("Enter");
  await page.keyboard.type("second");

  await page.keyboard.press("ControlOrMeta+/");
  const menu = page.getByRole("menu", { name: "Block" });
  await expect(menu).toBeVisible();
  // The field is beside the menu, not in it, and keeps focus while the arrows move the highlight.
  await expect(page.getByRole("searchbox", { name: "Search actions" })).toBeFocused();
  await page.keyboard.type("dupl");
  await expect(menu.getByRole("menuitem")).toHaveText([/^Duplicate/]);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(text).toBeFocused();

  await page.keyboard.press("ControlOrMeta+/");
  // As Notion's: no Move rows, which ⌘⇧↑ and ⌘⇧↓ do, and who last edited the block at its foot.
  await expect(menu.getByRole("menuitem", { name: /move up/i })).toHaveCount(0);
  await expect(page.locator("[data-slot=block-menu-footer]")).toContainText("Last editedAda Lovelace");
  await menu.getByRole("menuitem", { name: /duplicate/i }).click();
  const paragraphs = text.locator(":scope > p");
  await expect(paragraphs.filter({ hasText: "second" })).toHaveCount(2);
  await expect(text).toBeFocused();
  await page.keyboard.type("!");
  await expect(paragraphs.filter({ hasText: /^second!$/ })).toHaveCount(1);
});

test("the block menu's search keeps focus through ↓ and Enter", async ({ page }) => {
  // the block menu's search keeps focus: ↓ moves the highlight, Enter turns the block into a heading, and the text has focus again
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("a title");
  await page.keyboard.press("ControlOrMeta+/");
  const search = page.getByRole("searchbox", { name: "Search actions" });
  await expect(search).toBeFocused();
  await page.keyboard.type("head");
  // The kinds Turn into offers are rows of their own while searching; the first match is highlighted.
  const menu = page.getByRole("menu", { name: "Block" });
  await expect(menu.getByRole("menuitemradio", { name: "Heading 1", exact: true })).toHaveAttribute("data-highlighted", "");
  await page.keyboard.press("ArrowDown");
  const second = menu.getByRole("menuitemradio", { name: "Heading 2", exact: true });
  await expect(second).toHaveAttribute("data-highlighted", "");
  await expect(search).toBeFocused();
  await expect(search).toHaveAttribute("aria-activedescendant", (await second.getAttribute("id")) ?? "");
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(text.locator(":scope > h2").filter({ hasText: "a title" })).toHaveCount(1);
  await expect(text).toBeFocused();
});

test("the block menu's search finds text and background colors", async ({ page }) => {
  // the block menu's search finds colors as rows of their own, Brown text and Brown background, as Notion's does
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("paint me");
  const line = text.locator(":scope > p", { hasText: "paint me" });
  await page.keyboard.press("ControlOrMeta+/");
  await expect(page.getByRole("searchbox", { name: "Search actions" })).toBeFocused();
  await page.keyboard.type("brown");
  const menu = page.getByRole("menu", { name: "Block" });
  await expect(menu.getByRole("menuitemradio")).toHaveText([/Brown text$/, /Brown background$/]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(line).toHaveAttribute("data-background", "brown");
});

test("toolbar text color applies and shows as checked", async ({ page }) => {
  // text color from the toolbar applies to the selection and the menu shows it checked
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("paint me");
  await expect(text.locator("p").last()).toHaveText("paint me");
  for (let i = 0; i < 2; i++) await page.keyboard.press("Shift+ArrowLeft");
  const toolbar = page.locator("[data-slot=bubble-menu]");
  await toolbar.getByRole("button", { name: /^Color/ }).click();
  const red = page.getByRole("menuitemradio", { name: /^Red/ }).first();
  await red.click();
  await expect(text.locator("p").last().locator("[data-color]")).toHaveText("me");
  await expect(text).toBeFocused();
  // ⌘⇧H applies the color picked last.
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowLeft");
  for (let i = 0; i < 5; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press("ControlOrMeta+Shift+h");
  await expect(text.locator("p").last().locator("[data-color]").first()).toHaveText("paint");
  await toolbar.getByRole("button", { name: /^Color/ }).click();
  await expect(page.getByRole("menuitemradio", { name: /^Red/ }).first()).toHaveAttribute("aria-checked", "true");
});

test("Turn into from the grip ticks the block's own kind", async ({ page }) => {
  // through its handle, Turn into ticks what a block is: a list item, a quote and a callout of one paragraph each under the page's title, not Text
  for (const [kind, typed] of [
    ["Bulleted list", "- "],
    ["Quote", "/quote"],
    ["Callout", "/callout"],
  ] as const) {
    await page.goto("/");
    const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
    // A paragraph of its own at the page's top level, after the last.
    await text.locator(":scope > p").last().click();
    await page.keyboard.press(lineEnd);
    await page.keyboard.press("Enter");
    await page.keyboard.type(typed);
    if (kind !== "Bulleted list") await page.getByRole("option", { name: new RegExp(`^${kind}`) }).click();
    await page.keyboard.type(`${kind} words`);
    const line = text.locator("p", { hasText: `${kind} words` });
    const box = (await line.boundingBox())!;
    await page.mouse.move(box.x + 40, box.y + box.height / 2);
    await page.getByRole("button", { name: "Block options" }).click();
    await page.getByRole("menuitem", { name: "Turn into" }).click();
    const kinds = page.locator("[data-menu=turn-into]");
    await expect(kinds.getByRole("menuitemradio", { name: kind, exact: true })).toHaveAttribute("aria-checked", "true");
    await expect(kinds.getByRole("menuitemradio", { name: kind, exact: true })).not.toHaveAttribute("aria-disabled", "true");
    await expect(kinds.getByRole("menuitemradio", { name: "Text", exact: true })).toHaveAttribute("aria-checked", "false");
  }
});

test("Escape closes a submenu first, then the block menu", async ({ page }) => {
  // Escape closes a submenu the pointer opened first, then the block menu, as Notion's do
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("paint me");
  await page.keyboard.press("ControlOrMeta+/");
  const menu = page.getByRole("menu", { name: "Block" });
  await expect(page.getByRole("searchbox", { name: "Search actions" })).toBeFocused();
  const color = menu.getByRole("menuitem", { name: "Color" });
  await color.hover();
  await page.mouse.move((await color.boundingBox())!.x + 20, (await color.boundingBox())!.y + 8);
  const colors = page.locator("[data-menu=color]");
  await expect(colors).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(colors).toHaveCount(0);
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(text).toBeFocused();
  await expect(text.locator("p", { hasText: "paint me" }).locator("[data-background], [data-color]")).toHaveCount(0);
});

test("Color from the block menu colors the selected block", async ({ page }) => {
  // Color from the block's menu colors the block itself and keeps it selected, as Notion's does
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("paint me");
  const line = text.locator(":scope > p", { hasText: "paint me" });
  await page.keyboard.press("ControlOrMeta+/");
  const menu = page.getByRole("menu", { name: "Block" });
  await menu.getByRole("menuitem", { name: "Color" }).click();
  await page
    .locator("[data-menu=color]")
    .getByRole("menuitemradio", { name: /Brown background/ })
    .click();
  await expect(line).toHaveAttribute("data-background", "brown");
  await expect(line.locator("mark, [data-background]")).toHaveCount(0);
  await expect(line).toHaveAttribute("data-block-selected", "");
  await expect(line).toHaveCSS("border-radius", "6px");
  await expect(page.locator("[data-slot=bubble-menu]")).toHaveCount(0);

  await page.keyboard.press("ControlOrMeta+/");
  await menu.getByRole("menuitem", { name: "Color" }).click();
  await expect(page.locator("[data-menu=color]").getByRole("menuitemradio", { name: /Brown background/ })).toHaveAttribute("aria-checked", "true");
});

test("a submenu pick that changes nothing gives the text focus", { tag: "@landing" }, async ({ page }) => {
  // picking the color a block already has, from its handle's menu by the keys, closes the menu with focus in the text, as a pick that changes it does
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("plain");
  const box = (await text.locator(":scope > p", { hasText: /^plain$/ }).boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.getByRole("button", { name: "Block options" }).click();
  const menu = page.getByRole("menu", { name: "Block" });
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(menu.getByRole("menuitem", { name: "Color" })).toHaveAttribute("data-highlighted", "");
  await page.keyboard.press("ArrowRight");
  const current = page.locator("[data-menu=color]").getByRole("menuitemradio", { name: "Default text" });
  await expect(current).toHaveAttribute("aria-checked", "true");
  await expect(current).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(menu).toHaveCount(0);
  await expect(text).toBeFocused();
});

test("a handle-picked block stays selected through actions", async ({ page }) => {
  // a block picked by its handle stays selected as a block through Turn into, Color and a second Turn into, then Backspace deletes it, as Notion's does
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("turn me");
  const block = text.locator(":scope > *", { hasText: /^turn me$/ });
  const box = (await block.boundingBox())!;
  await page.mouse.move(box.x + 40, box.y + box.height / 2);
  await page.getByRole("button", { name: "Block options" }).click();
  const menu = page.getByRole("menu", { name: "Block" });
  const toolbar = page.locator("[data-slot=bubble-menu]");

  // By search and Enter.
  await page.keyboard.type("heading 3");
  await page.keyboard.press("Enter");
  await expect(text.locator("h3", { hasText: "turn me" })).toHaveAttribute("data-block-selected", "");
  await expect(toolbar).toHaveCount(0);

  // Still the block's: the menu opens on it again, and Color keeps it selected.
  await page.keyboard.press("ControlOrMeta+/");
  await menu.getByRole("menuitem", { name: "Color" }).click();
  await page
    .locator("[data-menu=color]")
    .getByRole("menuitemradio", { name: /Brown text/ })
    .click();
  await expect(text.locator("h3", { hasText: "turn me" })).toHaveAttribute("data-block-selected", "");
  await expect(toolbar).toHaveCount(0);

  // By the submenu, with the pointer: its long list starts level with the menu's top, as Notion's,
  // or moves up just enough to stay on screen, never hanging from the menu's foot.
  await page.keyboard.press("ControlOrMeta+/");
  await menu.getByRole("menuitem", { name: "Turn into" }).click();
  const submenu = page.locator("[data-menu=turn-into]");
  await expect(submenu).toBeVisible();
  const viewport = page.viewportSize()!;
  await expect
    .poll(async () => {
      const [sub, top] = [(await submenu.boundingBox())!, (await menu.boundingBox())!.y];
      return Math.abs(sub.y - Math.min(top, viewport.height - 8 - sub.height));
    })
    .toBeLessThanOrEqual(16);
  await page.getByRole("menuitemradio", { name: "Text" }).click();
  await expect(text.locator(":scope > p", { hasText: /^turn me$/ })).toHaveAttribute("data-block-selected", "");
  await expect(toolbar).toHaveCount(0);

  await page.keyboard.press("Backspace");
  await expect(text.getByText("turn me")).toHaveCount(0);
});

test("clicking Turn into opens it and keeps it open", async ({ page }) => {
  // a click on Turn into opens it, as resting on it does, and a second click leaves it open
  await page.goto("/");
  const text = page.getByRole("region", { name: "Notion" }).getByLabel("Page text");
  await text.locator(":scope > p").last().click();
  await page.keyboard.type("press me");
  await page.keyboard.press("ControlOrMeta+/");
  const row = page.getByRole("menu", { name: "Block" }).getByRole("menuitem", { name: "Turn into" });
  const box = (await row.boundingBox())!;
  // Pressed as it is reached, before a hover would open it.
  await page.mouse.move(box.x + 20, box.y + box.height / 2, { steps: 1 });
  await page.mouse.down();
  await page.mouse.up();
  const submenu = page.locator("[data-menu=turn-into]");
  await expect(submenu).toBeVisible({ timeout: 90 });
  await row.click();
  await expect(submenu).toBeVisible();
  await submenu.getByRole("menuitemradio", { name: "Heading 2", exact: true }).click();
  await expect(text.locator("h2", { hasText: "press me" })).toHaveCount(1);
});

test("Move to filters places and moves the block", async ({ page }) => {
  await page.goto("/examples/block-handle/");
  const text = page.getByLabel("Block handle with the app's actions");
  const block = text.locator(":scope > p", { hasText: "Thank the testers." });
  await block.click();
  await page.keyboard.press("ControlOrMeta+/");
  await page.getByRole("menu", { name: "Block" }).getByRole("menuitem", { name: "Move to" }).click();
  const places = page.locator("[data-menu=move-to]");
  await expect(places.getByRole("menuitem")).toHaveText(["Roadmap", "Archive"]);
  await places.getByRole("searchbox", { name: "Move block to" }).click();
  await page.keyboard.type("arch");
  await expect(places.getByRole("menuitem")).toHaveText(["Archive"]);
  await page.keyboard.press("Enter");
  await expect(block).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Moved" })).toHaveText("Thank the testers. → Archive");
  await expect(text).toBeFocused();
});
