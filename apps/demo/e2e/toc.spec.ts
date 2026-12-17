import { expect, test } from "@playwright/test";
import { positioned } from "./position";

test("a contents link jumps to its heading", async ({ page }) => {
  // a table of contents link jumps to its heading; the outline lights it and opens from the keyboard
  await page.goto("/examples/table-of-contents/");
  const text = page.getByLabel("Table of contents demo");
  const box = text.locator("xpath=..");
  const outline = page.getByRole("navigation", { name: "Outline" });

  await page.getByRole("navigation", { name: "Table of contents" }).getByRole("link", { name: "Timeline" }).click();
  const heading = text.getByRole("heading", { name: "Timeline" });
  await expect(heading).toHaveAttribute("data-toc-target", "");
  // It lands near the top of the box it scrolls in.
  // Where the scroll comes to rest.
  const top = (await positioned(heading)).y - (await box.boundingBox())!.y;
  expect(top).toBeGreaterThan(0);
  expect(top).toBeLessThan(100);
  await expect(outline.getByRole("link", { name: "Timeline" })).toHaveAttribute("aria-current", "location");

  // The list is hidden until it has focus or the pointer, and still in the tab order.
  await expect(outline).toHaveCSS("opacity", "0");
  await outline.getByRole("link", { name: "Goals" }).focus();
  await expect(outline).toHaveCSS("opacity", "1");
  await page.keyboard.press("Enter");
  await expect(text.getByRole("heading", { name: "Goals" })).toHaveAttribute("data-toc-target", "");

  // Typing clears the mark and the list follows the edit.
  await page.keyboard.type("Our ");
  await expect(text.locator("[data-toc-target]")).toHaveCount(0);
  await expect(outline.getByRole("link", { name: "Our Goals" })).toBeAttached();
});

test("the table of contents draws from its tokens alone", async ({ page }) => {
  // the package's table of contents is drawn by its styles.css from the --editor-toc-* tokens, with no CSS of the app's
  await page.goto("/examples/markdown/");
  // TableOfContentsView's markup, in an editor's content with no class of the registry's.
  const measure = (tokens: Record<string, string>, color?: string) =>
    page.evaluate(
      ([tokens, color]) => {
        const root = document.createElement("div");
        root.dataset.slot = "editor-content";
        root.style.cssText = "width: 400px; font-size: 16px";
        for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value);
        root.innerHTML = `
          <nav data-node="table_of_contents"${color ? ` style="color: ${color}"` : ""}>
            <div data-slot="toc-list">
              <a href="#a" data-slot="toc-link" data-level="1" style="--editor-toc-depth: 0"><span data-slot="toc-link-text">Plan</span></a>
              <a href="#b" data-slot="toc-link" data-level="2" style="--editor-toc-depth: 1"><span data-slot="toc-link-text">Goals</span></a>
            </div>
          </nav>`;
        document.body.prepend(root);
        const nav = getComputedStyle(root.querySelector("nav")!);
        const link = getComputedStyle(root.querySelector("[data-slot=toc-link]")!);
        const [top, nested] = [...root.querySelectorAll("[data-slot=toc-link-text]")].map((el) => getComputedStyle(el));
        const result = {
          nav: `${nav.fontSize} ${nav.color} ${nav.paddingTop}`,
          link: `${link.display} ${link.padding} ${link.textDecorationLine} ${link.whiteSpace} ${link.textOverflow}`,
          indent: `${top!.marginLeft} ${nested!.marginLeft}`,
          underline: `${nested!.backgroundSize} ${nested!.backgroundRepeat}`,
          line: nested!.backgroundImage,
        };
        root.remove();
        return result;
      },
      [tokens, color] as const,
    );

  // Muted is the page's shadcn --muted-foreground.
  expect(await measure({})).toMatchObject({
    nav: "14px oklch(0.556 0 0) 4px",
    link: "block 6px 2px none nowrap ellipsis",
    indent: "0px 24px",
    underline: "100% 1px repeat-x",
  });
  const set = await measure({
    "--editor-toc-font-size": "12px",
    "--editor-toc-foreground": "rgb(1, 2, 3)",
    "--editor-toc-indent": "10px",
    "--editor-toc-underline": "rgb(4, 5, 6)",
  });
  expect(set).toMatchObject({ nav: "12px rgb(1, 2, 3) 4px", indent: "0px 10px", line: "linear-gradient(rgb(4, 5, 6), rgb(4, 5, 6))" });
  // A block's own color wins over the token.
  expect((await measure({ "--editor-toc-foreground": "rgb(1, 2, 3)" }, "rgb(200, 0, 0)")).nav).toBe("14px rgb(200, 0, 0) 4px");
});
