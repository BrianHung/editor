import { expect, test } from "@playwright/test";

// Tall enough that the drags' starts and ends are on screen together.
test.use({ viewport: { width: 1280, height: 1600 } });

test("a block dropped over the middle of an image moves next to it", async ({ page }) => {
  await page.goto("/docs/image/");
  const editor = page.getByLabel("Image demo");
  await editor.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 120));
  const blocks = editor.locator(":scope > *");
  const tags = () => blocks.evaluateAll((els) => els.map((el) => (el.matches("[data-image-block]") ? "IMG" : el.tagName)));
  const image = editor.locator("[data-image-block]").first();
  await expect(image.locator("img")).toBeVisible();
  const before = await tags();
  const line = blocks.nth(before.indexOf("IMG") + 1);
  const text = (await line.textContent()) ?? "";

  // The line under the image, by its handle, onto the picture's top half: it goes above the image.
  const box = (await line.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 8);
  const handle = page.getByRole("button", { name: "Block options" });
  await expect.poll(async () => Math.abs(((await handle.boundingBox())?.y ?? -999) - box.y)).toBeLessThan(30);
  const from = (await handle.boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const to = (await image.locator("img").boundingBox())!;
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 4, { steps: 10 });
  await page.mouse.up();

  await expect.poll(async () => blocks.evaluateAll((els) => els.findIndex((el) => el.matches("[data-image-block]")))).toBe(before.indexOf("IMG") + 1);
  await expect(blocks.nth(before.indexOf("IMG"))).toHaveText(text);
});

test("/video takes a file link and plays it; a YouTube link makes an embed", async ({ page }) => {
  await page.goto("/docs/video/");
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
  await expect(editor.locator("[data-video] video[src='https://example.com/clip.mp4']")).toHaveAttribute("controls", "");

  await link("youtu.be/dQw4w9WgXcQ");
  await expect(editor.locator("[data-embed][data-provider='youtube']")).toHaveCount(1);
});
