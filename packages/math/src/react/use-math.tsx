import type { MathEditMode } from "@editor-components/math";
import type { NodeViewComponentProps } from "@editor-components/react";
import { type ReactNode, useContext, useMemo } from "react";
import { renderMath } from "./render";
import { useKatex } from "./use-katex";
import { MathLabels } from "./labels";

/** A node view's props, with the open equation's node decoration (`data-editing`) merged in. */
export type MathViewProps = Omit<NodeViewComponentProps, "ref"> & { "data-editing"?: MathEditMode };

/**
 * What an equation shows, and its state as `data-*`. The source is the node's text, in
 * `[data-slot=math-source]`: hidden, except while it is edited in place. The rendered equation is
 * `[data-slot=math-render]`: hidden while an inline equation is edited in place, and under the
 * source of a block one, previewing it.
 */
/** @internal */
export function useMath({ nodeProps, children, ...props }: MathViewProps, block: boolean) {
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
        ref={nodeProps.contentDOMRef}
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
        // Closed, it inherits the equation's uneditability. Its own `false` would make it an
        // uneditable part with no view of its own, which prosemirror-view, since 1.43, steps the
        // browser's cursor past: ⌘→ just before the equation would put the cursor inside it.
        contentEditable={inPlace ? false : undefined}
        hidden={inPlace && !block}
        {...(html === undefined ? { children: content } : { dangerouslySetInnerHTML: { __html: html } })}
      />
    ),
  };
}
