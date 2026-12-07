import type { MathEditMode } from "@editor-components/math";
import type { NodeViewComponentProps } from "@editor-components/react";
import { createContext, forwardRef, type ReactNode, type Ref, useContext, useMemo } from "react";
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

/** A node view's props, with the open equation's node decoration (`data-editing`) merged in. */
type Props = Omit<NodeViewComponentProps, "ref"> & { "data-editing"?: MathEditMode };

/**
 * What an equation shows, and its state as `data-*`. The source is the node's text, in
 * `[data-slot=math-source]`: hidden, except while it is edited in place. The rendered equation is
 * `[data-slot=math-render]`: hidden while an inline equation is edited in place, and under the
 * source of a block one, previewing it.
 */
function useMath({ nodeProps, children, ...props }: Props, block: boolean) {
  const labels = useContext(MathLabels);
  const latex = nodeProps.node.textContent;
  const inPlace = props["data-editing"] === "in-place";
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
  const Tag = block ? "div" : "span";
  return {
    props: {
      ...props,
      // Closed, the equation is one unit the cursor can't enter, so the browser never types into its
      // hidden source from beside it.
      contentEditable: inPlace ? undefined : false,
      "data-empty": empty ? "" : undefined,
      "data-loading": !empty && !rendered ? "" : undefined,
      "data-invalid": rendered?.error ? "" : undefined,
      title: rendered?.error && !block ? rendered.error : undefined,
    },
    source: (
      <Tag
        data-slot="math-source"
        ref={nodeProps.contentDOMRef as Ref<HTMLDivElement>}
        hidden={!inPlace}
        spellCheck={false}
        // In a line, its own box keeps the browser's cursor inside the source at either end.
        style={inPlace && !block ? { display: "inline-block" } : undefined}
      >
        {children}
      </Tag>
    ),
    // KaTeX's markup carries MathML, the equation's accessible name.
    render: (
      <Tag
        data-slot="math-render"
        contentEditable={false}
        hidden={inPlace && !block}
        {...(html === undefined ? { children: content } : { dangerouslySetInnerHTML: { __html: html } })}
      />
    ),
  };
}

/**
 * Inline math, rendered with KaTeX. Unstyled: `[data-math-inline]`, with `data-empty`,
 * `data-editing` (`"popover"` or `"in-place"`) and `data-invalid`, and `data-loading` while KaTeX
 * loads, when it shows its source; with nothing to render it holds a `[data-slot=math-placeholder]`.
 */
export const MathInlineView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MathInlineView(all, ref) {
  const { props, source, render } = useMath(all, false);
  return (
    <span {...props} ref={ref} data-math-inline="">
      {render}
      {source}
    </span>
  );
});

/** Block math, rendered with KaTeX in display mode, its preview under its source while edited in place. Unstyled: `[data-math-block]`, with the same states. */
export const MathBlockView = forwardRef<HTMLDivElement, NodeViewComponentProps>(function MathBlockView(all, ref) {
  const { props, source, render } = useMath(all, true);
  return (
    <div {...props} ref={ref} data-math-block="">
      {source}
      {render}
    </div>
  );
});
