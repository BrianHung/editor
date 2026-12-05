import { expect, type Page, test } from "@playwright/test";

async function chatgpt(page: Page) {
  await page.goto("/");
  await page.getByRole("tab", { name: "ChatGPT" }).click();
  const scene = page.getByRole("region", { name: "ChatGPT" });
  const box = scene.getByLabel("Ask anything");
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
  expect(Math.round((await menu.boundingBox())!.width)).toBe(Math.round(composer.width));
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
  // Polled: the menu scales in.
  await expect.poll(async () => Math.round((await menu.boundingBox())!.width)).toBe(Math.round(composer.width));
  await menu.getByRole("menuitem", { name: /Web search/ }).click();
  await expect(scene.getByRole("button", { name: "Remove Web search" })).toBeVisible();
  await expect(box).toBeFocused();
});
