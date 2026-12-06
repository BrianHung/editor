import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineMath } from "@editor-components/math";
import { defineMathViews } from "@editor-components/math/react";
import { Editor } from "@editor-components/react";
import { MathEditor } from "@/components/ui/math-editor";
import "@editor-components/math/katex.css";

const extension = union(defineBasicExtension(), defineMath(), defineMathViews());

const content = `
  <p>Click an equation to edit its TeX: <span data-math-inline data-latex="e^{i\\pi} + 1 = 0"></span>.</p>
  <div data-math-block data-latex="\\int_0^1 x^2\\,dx = \\tfrac{1}{3}"></div>
  <p>Type <code>$$x^2$$</code> for another.</p>
`;

export function MathDemo() {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Editor.Content aria-label="Math demo" className="w-full max-w-xl" />
      <MathEditor />
    </Editor.Root>
  );
}
