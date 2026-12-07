import { MATH_DRAFT_ATTR } from "@editor-components/math";
import type { NodeViewComponentProps } from "@editor-components/react";
import { createContext, forwardRef, type ReactNode, useContext, useMemo } from "react";
import { renderMath, useKatex } from "./render";

/** The words an equation shows when it has nothing to render. */
export interface MathLabels {
  /** An inline equation with no source. */
  emptyInline: string;
  /** A block equation with no source. */
  emptyBlock: string;
  /** An inline equation whose source doesn't parse. A block shows KaTeX's message instead. */
  invalidInline: string;
}

/** The English labels. */
export const defaultMathLabels: MathLabels = {
  emptyInline: "New equation",
  emptyBlock: "Add a TeX equation",
  invalidInline: "Invalid equation",
};

/** Other words for the empty and invalid states: wrap the editor in `<MathLabels.Provider value={…}>`. */
export const MathLabels = createContext<MathLabels>(defaultMathLabels);

type Props = Omit<NodeViewComponentProps, "ref"> & { [MATH_DRAFT_ATTR]?: string };

/**
 * What an equation shows, and its state as `data-*`. While it is open, the editing plugin's node
 * decoration hands the view `data-editing` and the draft as props, so it previews as you type.
 */
function useMath({ nodeProps, children: _, [MATH_DRAFT_ATTR]: draft, ...props }: Props, block: boolean) {
  const labels = useContext(MathLabels);
  const latex = draft ?? (nodeProps.node.attrs.latex as string);
  const ready = useKatex();
  const empty = !latex.trim();
  const rendered = useMemo(() => (ready && !empty ? renderMath(latex, block) : null), [ready, empty, latex, block]);
  let content: ReactNode = null;
  let html: string | undefined;
  if (empty) content = <span data-slot="math-placeholder">{block ? labels.emptyBlock : labels.emptyInline}</span>;
  // Until KaTeX is here, the source stands in.
  else if (!rendered) content = latex;
  else if (rendered.error) content = <span data-slot="math-placeholder">{block ? rendered.error : labels.invalidInline}</span>;
  else html = rendered.html;
  return {
    props: {
      ...props,
      "data-latex": nodeProps.node.attrs.latex,
      "data-empty": empty ? "" : undefined,
      "data-loading": !empty && !rendered ? "" : undefined,
      "data-invalid": rendered?.error ? "" : undefined,
      title: rendered?.error && !block ? rendered.error : undefined,
      contentEditable: false,
      ...(html === undefined ? {} : { dangerouslySetInnerHTML: { __html: html } }),
    },
    content,
  };
}

/**
 * Inline math, rendered with KaTeX. Unstyled: `[data-math-inline]`, with `data-empty`,
 * `data-editing` and `data-invalid`, and `data-loading` while KaTeX loads, when it shows its source;
 * with nothing to render it holds a `[data-slot=math-placeholder]`.
 */
export const MathInlineView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MathInlineView(all, ref) {
  const { props, content } = useMath(all, false);
  return (
    <span {...props} ref={ref} data-math-inline="">
      {content}
    </span>
  );
});

/** Block math, rendered with KaTeX in display mode. Unstyled: `[data-math-block]`, with the same states. */
export const MathBlockView = forwardRef<HTMLDivElement, NodeViewComponentProps>(function MathBlockView(all, ref) {
  const { props, content } = useMath(all, true);
  return (
    <div {...props} ref={ref} data-math-block="">
      {content}
    </div>
  );
});
