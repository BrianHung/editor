import { type NodeViewComponentProps, useEditorState } from "@editor-components/react";
import { forwardRef, useMemo } from "react";
import { mathEditing } from "@editor-components/math";
import { renderMath } from "./render";

/**
 * The source an equation shows: the draft while it is open for editing, so it previews as you type,
 * else its own. Read from the editor's state; a position read inside a selector is current.
 */
function useShownLatex({ node, getPos }: NodeViewComponentProps["nodeProps"]) {
  const editing = useEditorState((state) => {
    const open = mathEditing(state);
    return open && open.pos === getPos() ? open.draft : null;
  });
  return { latex: editing ?? (node.attrs.latex as string), editing: editing !== null };
}

/** Attributes both views share: what they show, and their state as `data-*`. */
function useMath(nodeProps: NodeViewComponentProps["nodeProps"], displayMode: boolean) {
  const { latex, editing } = useShownLatex(nodeProps);
  const rendered = useMemo(() => (latex.trim() ? renderMath(latex, displayMode) : null), [latex, displayMode]);
  return {
    "data-latex": nodeProps.node.attrs.latex,
    "data-empty": rendered ? undefined : "",
    "data-editing": editing ? "" : undefined,
    "data-invalid": rendered?.error ? "" : undefined,
    contentEditable: false,
    dangerouslySetInnerHTML: { __html: rendered?.html ?? "" },
  };
}

/** Inline math, rendered with KaTeX. Unstyled: `[data-math-inline]`, with `data-empty`, `data-editing`, `data-invalid`. */
export const MathInlineView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MathInlineView({ nodeProps, children: _, ...props }, ref) {
  return <span {...props} ref={ref} data-math-inline="" {...useMath(nodeProps, false)} />;
});

/** Block math, rendered with KaTeX in display mode. Unstyled: `[data-math-block]`, with the same states. */
export const MathBlockView = forwardRef<HTMLDivElement, NodeViewComponentProps>(function MathBlockView({ nodeProps, children: _, ...props }, ref) {
  return <div {...props} ref={ref} data-math-block="" {...useMath(nodeProps, true)} />;
});
