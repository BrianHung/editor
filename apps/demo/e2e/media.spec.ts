import { expect, test } from "@playwright/test";
import { positioned } from "./position";

// Tall enough that the drags' starts and ends are on screen together.
test.use({ viewport: { width: 1280, height: 1600 } });

test("a block dropped over the middle of an image moves next to it", async ({ page }) => {
  await page.goto("/examples/image/");
  const editor = page.getByLabel("Image demo");
  await editor.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 120));
  const blocks = editor.locator(":scope > *");
  const tags = () => blocks.evaluateAll((els) => els.map((el) => (el.matches("[data-node=image]") ? "IMG" : el.tagName)));
  const image = editor.locator("[data-node=image]").first();
  await expect(image.locator("img")).toBeVisible();
  const before = await tags();
  const line = blocks.nth(before.indexOf("IMG") + 1);
  const text = (await line.textContent()) ?? "";

  // The line under the image, by its handle, onto the picture's top half: it goes above the image.
  const box = (await line.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 8);
  const handle = page.getByRole("button", { name: "Block options" });
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
  const from = await positioned(handle);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const to = (await image.locator("img").boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 4, { steps: 10 });
  await page.mouse.up();

  await expect.poll(async () => blocks.evaluateAll((els) => els.findIndex((el) => el.matches("[data-node=image]")))).toBe(before.indexOf("IMG") + 1);
  await expect(blocks.nth(before.indexOf("IMG"))).toHaveText(text);
});

test("an empty image takes a link, then alt text", { tag: "@landing" }, async ({ page }) => {
  await page.goto("/examples/image/");
  const editor = page.getByLabel("Image demo");
  const empty = editor.locator("[data-node=image][data-empty]");
  await empty.getByRole("button", { name: "Add an image" }).click();
  // Clicked open, its first tab has focus but no ring; an arrow key shows it.
  const upload = page.getByRole("tab", { name: "Upload" });
  await expect(upload).toBeFocused();
  expect(await upload.evaluate((el) => el.matches(":focus-visible"))).toBe(false);
  await page.keyboard.press("ArrowRight");
  expect(await page.getByRole("tab", { name: "Link" }).evaluate((el) => el.matches(":focus-visible"))).toBe(true);
  await page.getByRole("tab", { name: "Link" }).click();
  await expect(page.getByText("Paste a link that starts with https://.")).toBeHidden();
  const src = new URL("/images/leaf.svg", page.url()).href;
  await page.getByRole("textbox", { name: "Link" }).fill(src);
  await page.keyboard.press("Enter");

  const image = editor.locator(`[data-node=image] img[src='${src}']`);
  await expect(image).not.toHaveAttribute("alt");
  await page.getByRole("button", { name: "Add alt text" }).click();
  await page.getByRole("textbox", { name: "Alt text" }).fill("A leaf");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(image).toHaveAttribute("alt", "A leaf");

  // The photo's right side drags it narrower (the leaf is drawn at its own small size).
  const photo = editor.getByRole("figure", { name: "Hills at dusk" });
  const picture = photo.getByRole("img");
  const box = (await picture.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const right = (await photo.locator("[data-slot=media-resize][data-side=right]").boundingBox())!;
  await page.mouse.move(right.x + right.width / 2, right.y + right.height / 2);
  await page.mouse.down();
  await page.mouse.move(right.x + right.width / 2 - 80, right.y + right.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await picture.boundingBox())!.width).toBeLessThan(box.width - 60);
});

test("/video plays a file link; a video site embeds", async ({ page }) => {
  await page.goto("/examples/video/");
  const editor = page.getByLabel("Video demo");
  await editor.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 120));
  const link = async (url: string) => {
    await editor.locator(":scope > p").last().click();
    await page.keyboard.type("/video");
    await page.keyboard.press("Enter");
    await page.getByRole("tab", { name: "Link" }).click();
    const field = page.getByRole("textbox", { name: "Link" });
    await expect(field).toBeFocused();
    await field.fill(url);
    await page.keyboard.press("Enter");
  };

  await link("https://example.com/clip.mp4");
  await expect(editor.locator("[data-node=video] video[src='https://example.com/clip.mp4']")).toHaveAttribute("controls", "");

  await link("youtu.be/dQw4w9WgXcQ");
  await expect(editor.locator("[data-node=embed][data-provider='youtube']")).toHaveCount(1);
});
