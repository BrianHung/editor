import { LOOKS, pasteOver } from "./looks";
import { expect, test } from "./test";

/*
 * A table's "+" bar for a new row shows under the table while the pointer is near its last row. The
 * text leaves it room there, so a pointer that goes on down to the next line clicks that line.
 */
for (const look of LOOKS)
  test(`${look.id}: the line under a table takes a click, not its add-row bar`, async ({ page }) => {
    await page.goto(look.url);
    const text = page.getByRole("textbox", { name: look.label, exact: true });
    await expect(text).toBeVisible();
    await pasteOver(page, text, "<p>before</p><table><tr><td><p>a</p></td><td><p>b</p></td></tr><tr><td><p>c</p></td><td><p>d</p></td></tr></table><p>after the table</p><p>last</p>");
    const rows = text.locator("tr");
    await expect(rows).toHaveCount(2);

    // the pointer comes down out of the table's last row, as a hand does, and lights the bar
    const cell = (await text.locator("td").last().boundingBox())!;
    await page.mouse.move(cell.x + 10, cell.y + cell.height / 2);
    const bar = page.getByRole("button", { name: "Add a row" });
    await expect(bar).toBeVisible();
    const next = text.locator("p", { hasText: "after the table" });
    const line = (await next.boundingBox())!;
    const room = (await bar.boundingBox())!;
    expect(room.y + room.height, "the bar ends above the next line").toBeLessThanOrEqual(line.y + 0.5);

    await page.mouse.move(line.x + 30, line.y + line.height / 2, { steps: 5 });
    await page.mouse.down();
    await page.mouse.up();
    await expect(rows).toHaveCount(2);
    await expect
      .poll(() => page.evaluate(() => getSelection()?.focusNode?.parentElement?.closest("p")?.textContent))
      .toBe("after the table");
  });
