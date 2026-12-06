import { expect, test } from "@playwright/test";

test("resting on a page mention loads a small read-only copy of the page under it; moving onto the card keeps it; a link switches it at once; typing closes it", async ({
  page,
}) => {
  await page.goto("/examples/hover-preview/");
  const text = page.getByLabel("Hover preview demo");
  // The card is in Base UI's portal; the page's own copy of the demo's code is not.
  const card = page.locator("[data-base-ui-portal]");
  const mention = text.locator("[data-mention][data-id=roadmap]");
  await mention.hover();
  await expect(card.getByText("What ships this quarter")).toBeVisible();
  const under = (await mention.boundingBox())!;
  expect((await card.getByText("What ships this quarter").boundingBox())!.y).toBeGreaterThan(under.y + under.height);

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
