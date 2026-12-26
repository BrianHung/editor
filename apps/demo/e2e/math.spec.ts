import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./test";
import { docEnd, lineEnd, lineStart } from "./keys";

// The math page's demos: equations edited in a popover, in place, and block equations only.
const modes = { popover: "Math demo", "in-place": "Math demo, edited in place" } as const;
type Mode = keyof typeof modes;

async function open(page: Page, mode: Mode) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/examples/math/");
  const editor = page.getByLabel(modes[mode], { exact: true });
  await expect(editor).toBeVisible();
  await expect(editor.locator("[data-node=math-inline] .katex")).toHaveCount(1);
  return { editor, errors };
}

/** A new empty line after the last one, with the cursor in it. */
async function newLine(page: Page, editor: Locator) {
  await editor.locator("p").last().click();
  await page.keyboard.press(docEnd);
  await page.keyboard.press("Enter");
  return editor.locator("p").last();
}

/** A line's text with each equation as its source in dollar signs, as it would be typed. */
const typed = (line: Locator) =>
  line.evaluate((node) => {
    const copy = node.cloneNode(true) as Element;
    for (const math of copy.querySelectorAll("[data-node=math-inline]")) math.replaceWith(`$${math.querySelector('[data-slot="math-source"]')!.textContent}$`);
    return copy.textContent;
  });
const source = (equation: Locator) => equation.locator('[data-slot="math-source"]');
const dialogs = (page: Page) => page.getByRole("dialog", { name: /equation$/ });
/** Leave an equation: Enter in the popover's field or in the source in place. */
const field = (page: Page) => page.getByRole("textbox", { name: "Equation (LaTeX)" });

test.describe("typing dollar signs", () => {
  test("$$x^2$$ in a line is inline math, never a block", async ({ page }) => {
    // the owner's sentence, typed: $$x^2$$ closed in a line is inline math, and never makes a block
    const { editor, errors } = await open(page, "popover");
    // After the line whose code span holds `$$`, then on a line of its own.
    await editor.locator("p").last().click();
    await page.keyboard.press(lineEnd);
    await page.keyboard.type(" Type $$x^2$$ for another.");
    const line = await newLine(page, editor);
    await page.keyboard.type("Type $$x^2$$ for another.");
    await expect(editor.locator("[data-node=math-block]")).toHaveCount(1);
    await expect(editor.locator("p code")).toHaveText(["$x^2$", "$$"]);
    await expect.poll(() => typed(editor.locator("p").nth(-2))).toBe("Type $x^2$ for another, or $$ on an empty line for a block. Type $x^2$ for another.");
    await expect.poll(() => typed(line)).toBe("Type $x^2$ for another.");
    expect(errors).toEqual([]);
  });

  test("$x$ is inline math; prices and code stay text", { tag: "@landing" }, async ({ page }) => {
    // $x$ is inline math; prices, escaped dollars and code stay text; Backspace takes a conversion back
    const { editor } = await open(page, "popover");
    const line = await newLine(page, editor);
    await page.keyboard.type("It costs $5 and $10, \\$x$ or `$y$` and $z$");
    await expect(line.locator("[data-node=math-inline]")).toHaveCount(1);
    await expect(line.locator("code")).toHaveText("$y$");
    await expect.poll(() => typed(line)).toBe("It costs $5 and $10, \\$x$ or $y$ and $z$");
    await page.keyboard.press("Backspace");
    await expect(line.locator("[data-node=math-inline]")).toHaveCount(0);
    await expect(line).toHaveText("It costs $5 and $10, \\$x$ or $y$ and $z$");
    // The cursor is after what came back.
    await page.keyboard.type("!");
    await expect(line).toHaveText("It costs $5 and $10, \\$x$ or $y$ and $z$!");
  });

  // Enter only: `$$ ` with a space is the first half of the same test.
  for (const key of ["Enter"]) {
    test(`$$ and ${key} on an empty line make a block equation`, async ({ page }) => {
      // $$ and ${key} on an empty line make a block equation, open; Backspace right after takes it back
      const { editor } = await open(page, "popover");
      await newLine(page, editor);
      await page.keyboard.type("$$ ");
      await expect(editor.locator("[data-node=math-block]")).toHaveCount(2);
      await expect(field(page)).toBeFocused();
      await page.keyboard.press("Backspace");
      await expect(editor.locator("[data-node=math-block]")).toHaveCount(1);
      await expect(editor.locator("p").last()).toHaveText("$$ ");

      await newLine(page, editor);
      await page.keyboard.type("$$");
      await page.keyboard.press(key);
      await expect(editor.locator("[data-node=math-block]")).toHaveCount(2);
      await expect(field(page)).toBeFocused();
      await page.keyboard.type("a^2");
      await expect(editor.locator("[data-node=math-block]").last().locator(".katex")).toHaveCount(1);
      await page.keyboard.press("Enter");
      await expect(dialogs(page)).toHaveCount(0);
      await expect(source(editor.locator("[data-node=math-block]").last())).toHaveText("a^2");
    });
  }
});

for (const mode of Object.keys(modes) as Mode[]) {
  test.describe(`edited ${mode}`, () => {
    /** Is the equation open, and where is the cursor in its source? */
    async function expectOpen(page: Page, equation: Locator, caret: "start" | "end") {
      await expect(equation).toHaveAttribute("data-editing", mode);
      if (mode === "popover") {
        await expect(field(page)).toBeFocused();
        const at = await field(page).evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd, el.value.length]);
        expect(at.slice(0, 2)).toEqual(caret === "start" ? [0, 0] : [at[2], at[2]]);
      } else {
        await expect(source(equation)).toBeVisible();
        const at = await page.evaluate(() => {
          const sel = getSelection()!;
          const range = document.createRange();
          const anchor = sel.anchorNode!;
          range.selectNodeContents((anchor.nodeType === 1 ? (anchor as Element) : anchor.parentElement!).closest('[data-slot="math-source"]')!);
          range.setEnd(sel.anchorNode!, sel.anchorOffset);
          return [range.toString().length, sel.isCollapsed];
        });
        expect(at).toEqual([caret === "start" ? 0 : await source(equation).evaluate((el) => el.textContent!.length), true]);
      }
    }

    test("arrows enter and leave an inline equation", async ({ page }) => {
      const { editor } = await open(page, mode);
      const line = await newLine(page, editor);
      await page.keyboard.type("a $xy$b");
      const equation = line.locator("[data-node=math-inline]");
      await expect(equation).toHaveCount(1);
      // From the left.
      await page.keyboard.press(lineStart);
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await expectOpen(page, equation, "start");
      await page.keyboard.press("ArrowLeft");
      await expect(equation).not.toHaveAttribute("data-editing");
      await page.keyboard.type("Q");
      await expect.poll(() => typed(line)).toBe("a Q$xy$b");
      // From the right, and out through the source to the right.
      await page.keyboard.press(lineEnd);
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowLeft");
      await expectOpen(page, equation, "end");
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("ArrowRight");
      await expect(equation).not.toHaveAttribute("data-editing");
      await page.keyboard.type("R");
      await expect.poll(() => typed(line)).toBe("a Q$xy$Rb");
    });

    test("equation editing: close, undo, redo, invalid TeX", async ({ page }) => {
      const { editor, errors } = await open(page, mode);
      const equation = editor.locator("[data-node=math-inline]");
      await equation.click();
      await expect(equation).toHaveAttribute("data-editing", mode);
      await page.keyboard.press("ControlOrMeta+a");
      if (mode === "in-place") {
        // ⌘A in the source selects the source.
        await page.keyboard.press("Backspace");
      }
      await page.keyboard.type("\\frac{");
      await expect(equation).toHaveAttribute("data-invalid", "");
      if (mode === "popover") await expect(page.locator("[data-slot=math-editor-error]")).toContainText("KaTeX parse error");
      await page.keyboard.press("Enter");
      await expect(equation).not.toHaveAttribute("data-editing");
      await expect(equation).toHaveAttribute("data-invalid", "");
      await expect(equation).toHaveText(/Invalid equation/);

      // A click opens it with all of it selected in the field, or the cursor at its end in place.
      await equation.click();
      if (mode === "popover") await page.keyboard.press(docEnd);
      await page.keyboard.type("1}{2}");
      await expect(equation.locator(".mfrac")).toHaveCount(1);
      await page.keyboard.press("Escape");
      await expect(equation).not.toHaveAttribute("data-editing");
      await expect(source(equation)).toHaveText("\\frac{1}{2}");
      await expect(editor).toBeFocused();
      // The cursor is after the equation. (Past the history's grouping delay, so this undoes on its own.)
      await page.waitForTimeout(600);
      await page.keyboard.type("!");
      await expect.poll(() => typed(editor.locator("p").first())).toMatch(/\$!\.$/);

      // The edits to the equation, close together, undo as one step, as typing does.
      await page.keyboard.press("ControlOrMeta+z");
      await expect.poll(() => typed(editor.locator("p").first())).toMatch(/\$\.$/);
      await page.keyboard.press("ControlOrMeta+z");
      await expect(source(equation)).toHaveText("e^{i\\pi} + 1 = 0");
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expect(source(equation)).toHaveText("\\frac{1}{2}");
      expect(errors).toEqual([]);
    });

    test("a block equation opens, breaks lines and leaves", async ({ page }) => {
      // a block equation: an arrow key or Enter opens it, Shift-Enter is a new line, Enter leaves it selected
      const { editor } = await open(page, mode);
      const block = editor.locator("[data-node=math-block]");
      // From the start of the line under it.
      await editor
        .locator("p")
        .nth(1)
        .click({ position: { x: 1, y: 4 } });
      await page.keyboard.press("ArrowUp");
      if (mode === "popover") {
        // An arrow key selects a block; Enter opens it.
        await expect(block).toHaveClass(/ProseMirror-selectednode/);
        await page.keyboard.press("Enter");
      }
      await expect(block).toHaveAttribute("data-editing", mode);
      if (mode === "popover") await page.keyboard.press(docEnd);
      await page.keyboard.press("Shift+Enter");
      await page.keyboard.type("+ 1");
      await expect.poll(() => source(block).evaluate((el) => el.textContent)).toBe("\\int_0^1 x^2\\,dx = \\tfrac{1}{3}\n+ 1");
      await page.keyboard.press("Enter");
      await expect(block).not.toHaveAttribute("data-editing");
      await expect(block).toHaveClass(/ProseMirror-selectednode/);
    });

    test("equations copy as $$ text and paste from HTML", async ({ page }) => {
      // copy and paste: text holds each equation in double dollar signs, as Notion reads it; the HTML pastes as an equation
      const { editor } = await open(page, mode);
      await newLine(page, editor);
      await page.keyboard.type("a $x^2$ b");
      await page.keyboard.press(lineStart);
      await page.keyboard.press(`Shift+${lineEnd}`);
      const copy = () =>
        editor.evaluate((el) => {
          const data = new DataTransfer();
          el.dispatchEvent(new ClipboardEvent("copy", { clipboardData: data, bubbles: true, cancelable: true }));
          return { text: data.getData("text/plain"), html: data.getData("text/html") };
        });
      // Once the editor has read the browser's selection.
      await expect.poll(async () => (await copy()).text).toBe("a $$x^2$$ b");
      const copied = await copy();
      await page.keyboard.press(lineEnd);
      await page.keyboard.press("Enter");
      await editor.evaluate((el, html) => {
        const data = new DataTransfer();
        data.setData("text/html", html);
        data.setData("text/plain", "ignored");
        el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      }, copied.html);
      const pasted = editor.locator("p").last();
      await expect(pasted.locator("[data-node=math-inline]")).toHaveCount(1);
      await expect.poll(() => typed(pasted)).toBe("a $x^2$ b");
    });
  });
}

test("a rendered equation is named by its MathML", async ({ page }) => {
  const { editor } = await open(page, "popover");
  await expect(editor.locator("[data-node=math-inline]").getByRole("math")).toHaveCount(1);
  await expect(editor.locator("[data-node=math-block]").getByRole("math")).toHaveCount(1);
});

test("clicking the block closes an open inline equation", async ({ page }) => {
  const { editor } = await open(page, "popover");
  await editor.locator("[data-node=math-inline]").click();
  await expect(dialogs(page)).toHaveAccessibleName("Inline equation");
  await editor.locator("[data-node=math-block]").click();
  await expect(dialogs(page)).toHaveCount(1);
  await expect(dialogs(page)).toHaveAccessibleName("Block equation");
  await expect(editor.locator("[data-editing]")).toHaveCount(1);
});

test("with block equations only, dollars stay text", async ({ page }) => {
  // with block equations only, dollars in a line stay text, ⌘⌥E does nothing, and $$ on an empty line makes an equation
  await page.goto("/examples/math/");
  const editor = page.getByLabel("Math demo, block equations only", { exact: true });
  await expect(editor.locator("[data-node=math-block] .katex")).toHaveCount(1);
  const line = await newLine(page, editor);
  await page.keyboard.type("a $x^2$ b");
  await page.keyboard.press("ControlOrMeta+Alt+e");
  await expect(line).toHaveText("a $x^2$ b");
  await expect(editor.locator("[data-node=math-inline]")).toHaveCount(0);
  await page.keyboard.press("Enter");
  await page.keyboard.type("$$");
  await page.keyboard.press("Enter");
  await expect(editor.locator("[data-node=math-block]")).toHaveCount(2);
});
