import { expect, test } from "@playwright/test";
import { positioned } from "./position";

test("resting on a page mention shows a preview card", async ({ page }) => {
  // resting on a page mention loads a small read-only copy of the page under it; moving onto the card keeps it; a link switches it at once; typing closes it
  // Room below the demo, so the card opens under the mention rather than flipping above it.
  await page.setViewportSize({ width: 1280, height: 1400 });
  await page.goto("/examples/link-popover/");
  const text = page.getByLabel("Link preview demo");
  // The card is in Base UI's portal; the page's own copy of the demo's code is not.
  const card = page.locator("[data-base-ui-portal]");
  const mention = text.locator("[data-node=mention][data-id=roadmap]");
  await mention.hover();
  await expect(card.getByText("What ships this quarter")).toBeVisible();
  const under = (await mention.boundingBox())!;
  expect((await positioned(card.getByText("What ships this quarter"))).y).toBeGreaterThan(under.y + under.height);

  // The page's own blocks, drawn by a read-only editor.
  const preview = card.getByRole("img", { name: "🗺️ Roadmap" });
  await expect(preview.locator("[contenteditable=false] h2", { hasText: "This quarter" })).toBeVisible();
  await preview.hover();
  await page.waitForTimeout(300);
  await expect(card.getByText("What ships this quarter")).toBeVisible();

  await text.getByRole("link", { name: "this link" }).hover();
  await expect(card.getByText("https://prosemirror.net")).toBeVisible();
  await expect(card.getByText("What ships this quarter")).toBeHidden();

  await text.click();
  await page.keyboard.type("x");
  await expect(card.getByText("https://prosemirror.net")).toBeHidden();
});

test("a keyboard-selected mention opens its card", async ({ page }) => {
  // a mention selected from the keyboard opens its card, as resting the pointer on it does; Escape closes it
  await page.goto("/examples/link-popover/");
  const text = page.getByLabel("Link preview demo");
  const card = page.locator("[data-base-ui-portal]");
  // At the start of the line (Home doesn't move the cursor on a Mac).
  await text
    .locator("p")
    .first()
    .click({ position: { x: 1, y: 8 } });
  for (let i = 0; i < "Rest the pointer on ".length; i++) await page.keyboard.press("ArrowRight");
  // Past the space, the arrow selects the mention.
  await page.keyboard.press("ArrowRight");
  await expect(card.getByText("What ships this quarter")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card.getByText("What ships this quarter")).toBeHidden();
});

test("the card never shows empty", async ({ page }) => {
  // the card is never visible without its content: it loads while the pointer rests, opens once at its size, switches without an empty frame, opens at once from the cache, and never shows for a pass-by
  await page.goto("/examples/link-popover/");
  const text = page.getByLabel("Link preview demo");
  const card = page.locator("[data-base-ui-portal]");
  // Every frame, note what an open card holds: its text, whether a placeholder pulses, its size.
  await page.evaluate(() => {
    const frames: { text: string; pulse: boolean; width: number; height: number }[] = [];
    (window as unknown as { frames_: typeof frames }).frames_ = frames;
    const tick = () => {
      const popup = document.querySelector("[data-base-ui-portal] [data-open]");
      if (popup) {
        const { width, height } = popup.getBoundingClientRect();
        frames.push({ text: popup.textContent ?? "", pulse: !!popup.querySelector(".animate-pulse"), width, height });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const frames = () =>
    page.evaluate(() => (window as unknown as { frames_: { text: string; pulse: boolean; width: number; height: number }[] }).frames_.splice(0));

  // Passing over a mention without resting shows nothing.
  const roadmap = text.locator("[data-node=mention][data-id=roadmap]");
  const ada = text.locator("[data-node=mention][data-id=ada]");
  await roadmap.hover();
  await page.waitForTimeout(150);
  await page.mouse.move(0, 0);
  await page.waitForTimeout(900);
  expect(await frames()).toEqual([]);

  // Resting: the lookup runs during the delay, so the card opens once, already full, at one size.
  await roadmap.hover();
  await expect(card.getByText("What ships this quarter")).toBeVisible();
  await page.waitForTimeout(400);
  let seen = await frames();
  expect(seen.length).toBeGreaterThan(0);
  for (const frame of seen) {
    expect(frame.pulse).toBe(false);
    expect(frame.text).toContain("What ships this quarter");
  }
  expect(new Set(seen.map((f) => `${Math.round(f.width)}x${Math.round(f.height)}`)).size).toBe(1);

  // Moving to the person: the card keeps the page until the person is ready, never empty between.
  await ada.hover();
  await expect(card.getByText("Engineering")).toBeVisible();
  seen = await frames();
  for (const frame of seen) {
    expect(frame.pulse).toBe(false);
    expect(frame.text.includes("What ships this quarter") || frame.text.includes("Engineering")).toBe(true);
  }

  // Off and back on: the page is cached, so the card opens full right after the 500ms delay, not
  // after the 300ms lookup too.
  await page.mouse.move(0, 0);
  await expect(card.getByText("Engineering")).toBeHidden();
  await frames();
  const opened = page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const mention = document.querySelector("[aria-label='Link preview demo'] [data-node=mention][data-id=roadmap]")!;
        mention.addEventListener(
          "pointerover",
          () => {
            const start = performance.now();
            const tick = () => (document.querySelector("[data-base-ui-portal] [data-open]") ? resolve(performance.now() - start) : requestAnimationFrame(tick));
            tick();
          },
          { once: true },
        );
      }),
  );
  await roadmap.hover();
  expect(await opened).toBeLessThan(700);
  await expect(card.getByText("What ships this quarter")).toBeVisible();
  for (const frame of await frames()) expect(frame.text).toContain("What ships this quarter");
});
