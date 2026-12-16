import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { Editor } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { defineMath } from "../src";
import { defineMathViews } from "../src/react";
import { loadKatex } from "../src/react/render";

afterEach(cleanup);

const extension = union(defineBasicExtension(), defineMath(), defineMathViews());
const content = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [
        { type: "text", text: "a " },
        { type: "math_inline", content: [{ type: "text", text: "x^2" }] },
      ],
    },
  ],
};

// `useKatex` loads KaTeX only for the view's document (`useEditorView()?.dom.ownerDocument`).
// `Editor.Static` (what `@editor-components/message` draws sent messages with) has no view, so
// KaTeX is never loaded or marked ready there, and its equations show their TeX source for good.
test("an equation drawn by Editor.Static renders with KaTeX", async () => {
  // Even with KaTeX and its faces already loaded in this document.
  await loadKatex(document);
  const { container } = render(
    <Editor.Static extension={extension} content={content}>
      <Editor.Content />
    </Editor.Static>,
  );
  // Give KaTeX (a dynamic import) and the faces every chance to load.
  for (let i = 0; i < 20; i++) await act(() => new Promise((r) => setTimeout(r, 25)));
  const equation = container.querySelector("[data-node=math_inline]")!;
  expect(equation.hasAttribute("data-loading")).toBe(false);
  expect(equation.querySelector(".katex")).not.toBeNull();
});
