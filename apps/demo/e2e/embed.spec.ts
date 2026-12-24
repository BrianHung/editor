import type { Locator, Page, Route } from "@playwright/test";
import { expect, test } from "./test";
import { positioned } from "./position";

/** Drag `block` by its handle to a point in `target`, with the pointer, as a person would. */
async function dragBlock(page: Page, block: Locator, target: Locator, y: (box: { height: number }) => number) {
  // From the margin beside it, as a selected frame takes the pointer's moves itself.
  const box = (await block.boundingBox())!;
  await page.mouse.move(box.x - 16, box.y + 20);
  const handle = page.getByRole("button", { name: "Block options" });
  // The handle has come over to this block.
  await expect.poll(async () => ((await handle.boundingBox())?.y ?? -1) - box.y).toBeGreaterThanOrEqual(0);
  await expect.poll(async () => ((await handle.boundingBox())?.y ?? Infinity) - box.y).toBeLessThan(40);
  const from = await positioned(handle);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  const to = (await target.boundingBox())!;
  await page.mouse.move(to.x + 40, to.y + y(to), { steps: 8 });
  await page.mouse.up();
}

// Tall enough that the drags' starts and ends are on screen together.
test.use({ viewport: { width: 1280, height: 1600 } });

test("/embed embeds a link that its handle can drag", async ({ page }) => {
  await page.goto("/examples/embed/");
  const editor = page.getByLabel("Embed demo");
  // Clear of the sticky header.
  await editor.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().top - 120));
  const blocks = editor.locator(":scope > *");
  const embeds = editor.locator("[data-node=embed]");
  await expect(embeds).toHaveCount(1);

  await editor.locator(":scope > p").last().click();
  await page.keyboard.type("/embed");
  await page.keyboard.press("Enter");
  const field = page.getByRole("textbox", { name: "Link" });
  await expect(field).toBeFocused();
  await field.fill("youtu.be/dQw4w9WgXcQ");
  await page.keyboard.press("Enter");
  const added = embeds.nth(1);
  await expect(added).toHaveAttribute("data-provider", "youtube");
  await expect(added.locator("iframe")).toHaveAttribute("sandbox", /allow-scripts/);

  const order = () => blocks.evaluateAll((els) => els.map((el) => (el.matches("[data-node=embed]") ? el.getAttribute("data-url") : el.tagName)));

  // Over the first block's top, so the new embed lands first.
  await dragBlock(page, added, blocks.first(), () => 4);
  await expect.poll(async () => (await order())[0]).toContain("dQw4w9WgXcQ");

  // A second drag still works: the moved embed goes back below the first paragraph.
  await dragBlock(page, embeds.first(), editor.locator(":scope > p").first(), (box) => box.height - 4);
  await expect.poll(async () => (await order()).findIndex((b) => b?.includes("dQw4w9WgXcQ"))).toBeGreaterThan(0);
});

/** How bright a picture is, 0 (black) to 255 (white), on average: decoded in the page, as Node has no PNG decoder here. */
async function brightness(page: Page, png: Buffer): Promise<number> {
  return page.evaluate(async (data) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
    const context = canvas.getContext("2d")!;
    context.drawImage(img, 0, 0);
    const { data: pixels } = context.getImageData(0, 0, img.width, img.height);
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) sum += (pixels[i]! + pixels[i + 1]! + pixels[i + 2]!) / 3;
    return sum / (pixels.length / 4);
  }, png.toString("base64"));
}

test.describe("dark", () => {
  test.use({ colorScheme: "dark" });

  test("an unpainted frame shows its own background", async ({ page }) => {
    // a frame whose page hasn't painted shows the frame's background, not the browser's white
    // The player's page names no color scheme and paints nothing until its picture comes, which never does.
    const held: Route[] = [];
    await page.route("https://www.youtube-nocookie.com/**", (route) => {
      if (route.request().url().endsWith("/held.png")) return void held.push(route);
      return route.fulfill({ contentType: "text/html", body: '<!doctype html><img src="https://www.youtube-nocookie.com/held.png" alt="">' });
    });
    // Not to the page's load, which waits for the frame's.
    await page.goto("/examples/embed/", { waitUntil: "domcontentloaded" });
    const embed = page.getByLabel("Embed demo").locator("[data-node=embed]").first();
    const frame = embed.locator("iframe");
    await frame.scrollIntoViewIfNeeded();
    await expect(frame.contentFrame().locator("img")).toBeAttached();
    await expect(embed).toHaveAttribute("data-loading", "");
    expect(await frame.evaluate((el) => getComputedStyle(el).colorScheme)).toBe("light");
    // Dark, like the page around it: the browser's white would be ~255.
    expect(await brightness(page, await frame.screenshot())).toBeLessThan(64);
    for (const route of held) await route.abort();
  });

  test("an unfetched bookmark shows its host as title", async ({ page }) => {
    await page.goto("/examples/embed/");
    const bookmark = page.getByLabel("Embed demo").locator("[data-node=bookmark]");
    await expect(bookmark).not.toHaveAttribute("data-loading");
    const title = bookmark.locator('[data-slot="bookmark-title"]');
    await expect(title).toHaveText("prosemirror.net");
    const color = (el: Element) => getComputedStyle(el).color;
    expect(await title.evaluate(color)).toBe(await bookmark.locator('[data-slot="bookmark-card"]').evaluate(color));
  });
});
