import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { math } from "../src/react";
import { loadKatex } from "../src/react/render";

afterEach(cleanup);

const extension = [basicSetup(), math()];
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
    <Editor.Static extensions={extension} content={content}>
      <Editor.Content />
    </Editor.Static>,
  );
  // Until KaTeX (a dynamic import) and the faces have loaded, however long that takes here: a fix that
  // didn't work never draws it, and the test's time limit says so.
  const equation = container.querySelector("[data-node=math-inline]")!;
  while (!equation.querySelector(".katex")) await act(() => new Promise((r) => setTimeout(r, 25)));
  expect(equation.hasAttribute("data-loading")).toBe(false);
});
