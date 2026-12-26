import { LOOKS, pasteOver } from "./looks";
import { expect, test } from "./test";

/*
 * A table in every look: the cells a selection holds are drawn, as the shared states draw them
 * (editor-states.ts), and the table is as wide as its columns, so a column dragged narrower gets
 * narrower however wide the page is.
 */
for (const look of LOOKS)
  test(`${look.id}: selected cells show, and a table is as wide as its columns`, { tag: "@landing" }, async ({ page }) => {
    await page.goto(look.url);
    const text = page.getByRole("textbox", { name: look.label, exact: true });
    await expect(text).toBeVisible();
    await pasteOver(page, text, "<table><tr><td><p>a</p></td><td><p>b</p></td></tr><tr><td><p>c</p></td><td><p>d</p></td></tr></table><p>after</p>");
    const cells = text.locator("td");
    await expect(cells).toHaveCount(4);

    const table = text.locator("table");
    const widths = await table.evaluate((el) => ({
      table: el.getBoundingClientRect().width,
      columns: [...el.querySelectorAll("tr:first-child > *")].reduce((sum, cell) => sum + cell.getBoundingClientRect().width, 0),
      room: (el.parentElement as HTMLElement).clientWidth,
    }));
    expect(Math.abs(widths.table - widths.columns), "the table is its columns' width").toBeLessThan(2);
    expect(widths.table, "and no wider than they ask, where the page has room").toBeLessThan(widths.room);

    // a drag from the first cell to the last, as a hand selects cells
    const from = (await cells.first().boundingBox())!;
    const to = (await cells.last().boundingBox())!;
    await page.mouse.move(from.x + 8, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(text.locator("[data-cell-selected]")).toHaveCount(4);
    const ring = await cells.first().evaluate((el) => {
      const after = getComputedStyle(el, "::after");
      return { content: after.content, top: after.borderTopWidth, left: after.borderLeftWidth, color: after.borderTopColor };
    });
    expect(ring.content, "the selected cell draws its ring").not.toBe("none");
    expect(ring.top).toBe("2px");
    expect(ring.left).toBe("2px");
    expect(ring.color).not.toBe("rgba(0, 0, 0, 0)");
  });
