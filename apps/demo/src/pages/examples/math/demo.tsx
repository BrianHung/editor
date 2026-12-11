import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions/basic";
import { defineMath, type MathEditMode } from "@editor-components/math";
import { defineMathViews } from "@editor-components/math/react";
import { Editor } from "@editor-components/react";
import { MathEditor } from "@/components/ui/math-editor";
import "@editor-components/math/katex.css";

const extension = (edit: MathEditMode) => union(defineBasicExtension(), defineMath({ edit }), defineMathViews());
const popover = extension("popover");
const inPlace = extension("in-place");

const content = (verb: string) => `
  <p>${verb} an equation to edit its TeX: <span data-node="math_inline">e^{i\\pi} + 1 = 0</span>.</p>
  <div data-node="math_block">\\int_0^1 x^2\\,dx = \\tfrac{1}{3}</div>
  <p>Type <code>$x^2$</code> for another, or <code>$$</code> on an empty line for a block.</p>
`;

/** Equations edited in a popover under them. */
export function MathDemo() {
  return (
    <Editor.Root extension={popover} defaultContent={content("Click")}>
      <Editor.Content aria-label="Math demo" className="w-full max-w-xl" />
      <MathEditor />
    </Editor.Root>
  );
}

/** Equations edited in place, their source in the line. */
export function MathInPlaceDemo() {
  return (
    <Editor.Root extension={inPlace} defaultContent={content("Click or arrow into")}>
      <Editor.Content aria-label="Math demo, edited in place" className="w-full max-w-xl" />
    </Editor.Root>
  );
}

const blocksOnly = union(defineBasicExtension(), defineMath({ inline: false }), defineMathViews());

/** Block equations only, for a document that can't hold an inline node with text of its own. */
export function MathBlockDemo() {
  return (
    <Editor.Root
      extension={blocksOnly}
      defaultContent={`
        <div data-node="math_block">e^{i\\pi} + 1 = 0</div>
        <p>Type <code>$$</code> on an empty line for an equation. <code>$x^2$</code> in a line stays text.</p>
      `}
    >
      <Editor.Content aria-label="Math demo, block equations only" className="w-full max-w-xl" />
      <MathEditor />
    </Editor.Root>
  );
}
