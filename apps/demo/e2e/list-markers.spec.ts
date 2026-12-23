import { expect, test } from "@playwright/test";

/*
 * A look may draw a list's marker itself, as an item's `::before`. Its rules for nested lists then
 * must not give the item a `::marker` too, or a nested number reads "a. a.".
 */
test("every look draws one marker per list item", async ({ page }) => {
  // each Gallery look, nested and flat lists three levels deep: one marker per bullet or numbered item
  for (const look of ["notion", "linear", "slack", "claude", "chatgpt"]) {
    await page.goto(`/gallery/#${look}`);
    await page.reload();
    const card = page.locator('[data-slot="card"]', { hasText: "Nested lists above" });
    await expect(card.locator("li").first()).toBeVisible();
    const counts = await card.evaluate((root) =>
      [...root.querySelectorAll("li")].map((li) => {
        const drawn = (content: string) => !["none", "normal", '""'].includes(content);
        const item = getComputedStyle(li);
        const marker = item.display === "list-item" && item.listStyleType !== "none" && getComputedStyle(li, "::marker").content !== "none";
        return Number(marker) + Number(drawn(getComputedStyle(li, "::before").content));
      }),
    );
    expect(counts.length, look).toBe(6);
    expect(counts, look).toEqual([1, 1, 1, 1, 1, 1]);
  }
});
