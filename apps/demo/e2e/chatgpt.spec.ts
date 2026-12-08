import { expect, type Page, test } from "@playwright/test";
import { positioned } from "./position";

async function chatgpt(page: Page) {
  await page.goto("/gallery/#chatgpt");
  // The gallery's first ChatGPT scene is its new chat; the home page shows a conversation.
  const scene = page.getByRole("region", { name: "ChatGPT" }).first();
  const box = scene.getByLabel("Ask ChatGPT");
  await box.click();
  return { scene, box };
}

test("ChatGPT's box is one line until the text needs two, and the voice button turns into send", async ({ page }) => {
  const { scene, box } = await chatgpt(page);
  const composer = scene.locator("[data-slot=message-composer]");
  await expect(scene.getByRole("button", { name: "Start Voice" })).toBeVisible();
  expect((await composer.boundingBox())!.height).toBe(52);
  await page.keyboard.type("hi");
  await expect(scene.getByRole("button", { name: "Send" })).toBeEnabled();
  expect((await composer.boundingBox())!.height).toBe(52);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("there");
  await expect.poll(async () => (await composer.boundingBox())!.height).toBe(127);
  // The text keeps the top row through a delete, until the box is empty.
  await page.keyboard.press("Backspace");
  await expect.poll(async () => (await composer.boundingBox())!.height).toBe(127);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await expect.poll(async () => (await composer.boundingBox())!.height).toBe(52);
  await expect(box).toBeFocused();
});

test("ChatGPT's `@` offers tools and apps as wide as the box: a tool becomes a pill, an app a chip", async ({ page }) => {
  const { scene, box } = await chatgpt(page);
  await page.keyboard.type("@");
  const menu = page.getByRole("listbox", { name: "Tools and apps" });
  await expect(menu).toBeVisible();
  const composer = (await scene.locator("[data-slot=message-composer]").boundingBox())!;
  expect(Math.round((await positioned(menu)).width)).toBe(Math.round(composer.width));
  // With a query, the results sort under headings.
  await page.keyboard.type("s");
  await expect(menu.getByRole("group", { name: "Plugins" })).toBeVisible();
  await page.keyboard.press("Backspace");
  await page.keyboard.type("web");
  await page.keyboard.press("Enter");
  await expect(box).toHaveText("");
  const pill = scene.getByRole("button", { name: "Remove Web search" });
  await expect(pill).toBeVisible();
  // A tool alone isn't a message, and Backspace in the empty box takes it off.
  await expect(scene.getByRole("button", { name: "Send" })).toBeDisabled();
  await page.keyboard.press("Backspace");
  await expect(pill).toHaveCount(0);

  await page.keyboard.type("ab @spre");
  await page.keyboard.press("Tab");
  const chip = box.locator("[data-mention][data-kind=app]");
  await expect(chip).toHaveText("Spreadsheets");
  await expect(chip).toHaveAttribute("contenteditable", "false");
  // The caret steps over the chip, and one Backspace deletes it whole.
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Backspace");
  await expect(chip).toHaveCount(0);
  await expect(box).toHaveText("ab ");
});

test("ChatGPT's `/` lists commands anywhere a word starts; `:` is just text; Shift+Enter continues a list", async ({ page }) => {
  const { box } = await chatgpt(page);
  await page.keyboard.type("hi /stu");
  const menu = page.getByRole("listbox", { name: "Slash commands" });
  await expect(menu.getByRole("option")).toHaveCount(1);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Remove Study" })).toBeVisible();
  await expect(box).toHaveText("hi ");
  await page.keyboard.type(":smile");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("- one");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("two");
  await expect(box.locator("ul li")).toHaveText(["one", "two"]);
});

test("ChatGPT's `+` opens the same tools as wide as the box, and the text keeps the caret after a pick", async ({ page }) => {
  const { scene, box } = await chatgpt(page);
  await scene.getByRole("button", { name: "Add files and more" }).click();
  const menu = page.getByRole("menu");
  const composer = (await scene.locator("[data-slot=message-composer]").boundingBox())!;
  // The menu scales in: its box once it has settled.
  expect(Math.round((await positioned(menu)).width)).toBe(Math.round(composer.width));
  await menu.getByRole("menuitem", { name: /Web search/ }).click();
  await expect(scene.getByRole("button", { name: "Remove Web search" })).toBeVisible();
  await expect(box).toBeFocused();
});

test("ChatGPT's model button opens an effort slider under the box; the name above it swaps in the models", async ({ page }) => {
  const { scene, box } = await chatgpt(page);
  const button = scene.getByRole("button", { name: "Select ChatGPT model" });
  await expect(button).toHaveText("Medium");
  // Its name and keys show under it (Base UI's tooltips are visual; the button keeps its own name).
  await button.hover();
  await expect(page.getByText("⌃⇧M")).toBeVisible();
  await button.click();
  await expect(button).toHaveText("Thinking effort");
  const panel = page.getByRole("dialog", { name: "Thinking effort" });
  const slider = panel.getByRole("slider", { name: "Thinking effort" });
  await expect(slider).toHaveAttribute("aria-valuetext", "Medium, 2 of 3");
  await slider.focus();
  await page.keyboard.press("ArrowRight");
  await expect(slider).toHaveAttribute("aria-valuetext", "High, 3 of 3");
  // Its right edge is the button's, and it touches the box: under it, or over it where there's no room.
  const p = await positioned(panel);
  const [b, c] = await Promise.all([button.boundingBox(), scene.locator("[data-slot=message-composer]").boundingBox()]);
  expect(Math.round(p!.x + p!.width)).toBe(Math.round(b!.x + b!.width));
  expect([Math.round(c!.y + c!.height), Math.round(c!.y - p!.height)]).toContain(Math.round(p!.y));

  await panel.getByRole("button", { name: "Select model" }).click();
  await expect(panel.getByRole("radio", { name: "GPT-6.2" })).toBeFocused();
  await panel.getByRole("radio", { name: "GPT-6", exact: true }).click();
  await expect(panel).toHaveCount(0);
  await expect(button).toHaveText("High");
  await expect(box).toBeFocused();
});

test("ChatGPT's `/` Model opens its efforts in the list's place, as the app does: Tab, Enter or a click, not →; Escape closes the menu", async ({ page }) => {
  const { scene, box } = await chatgpt(page);
  await page.keyboard.type("/");
  const commands = page.getByRole("listbox", { name: "Slash commands" });
  const model = commands.getByRole("option", { name: /^Model/ });
  await expect(model).toHaveAttribute("aria-haspopup", "listbox");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(box).toHaveAttribute("aria-activedescendant", (await model.getAttribute("id"))!);
  await page.keyboard.press("ArrowRight");
  await expect(commands).toBeVisible();
  await page.keyboard.press("Tab");
  // Focus stays in the text, its active option now the submenu's first.
  const efforts = page.getByRole("listbox", { name: "Model" });
  const instant = efforts.getByRole("option", { name: /^Instant/ });
  await expect(efforts.getByRole("option")).toHaveCount(3);
  await expect(box).toHaveAttribute("aria-activedescendant", (await instant.getAttribute("id"))!);
  await expect(efforts.getByRole("option", { name: /^Medium.*current/ })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(efforts).toHaveCount(0);
  await expect(box).toHaveText("");
  await expect(scene.getByRole("button", { name: "Select ChatGPT model" })).toHaveText("High");

  await page.keyboard.type("/mod");
  await page.keyboard.press("Enter");
  await expect(efforts).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
  await expect(box).toHaveText("/mod");
});
test("ChatGPT: a list taller than its menu fades 16px at each end with more past it", async ({ page }) => {
  await chatgpt(page);
  await page.keyboard.type("/");
  const list = page.locator("[data-slot=autocomplete-list]");
  await expect(list.getByRole("option").first()).toBeVisible();
  await list.evaluate((el) => {
    el.style.maxHeight = "120px"; // shorter than its rows
  });
  await expect.poll(() => list.evaluate((el) => el.style.maskImage)).toMatch(/rgb\(0, 0, 0\) 0px, .*rgb\(0, 0, 0\) calc\(100% - 16px\)/);
  await list.evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  await expect.poll(() => list.evaluate((el) => el.style.maskImage)).toMatch(/rgb\(0, 0, 0\) 16px, rgb\(0, 0, 0\) calc\(100% - 0px\)/);
});
