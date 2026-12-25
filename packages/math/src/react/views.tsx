import type { Extension } from "@editor-components/core";
import { joinProps, type NodeViewComponentProps, useNodeView, usePhrase } from "@editor-components/react";
import { forwardRef, type ReactNode, useMemo } from "react";
import { type MathEditMode, math as baseMath, type MathOptions } from "@editor-components/math";
import { renderMath, useKatex } from "./render";
import { nodeComponents } from "@editor-components/core/binding";

/** A node view's props, with the open equation's node decoration (`data-editing`) merged in. */
type MathViewProps = Omit<NodeViewComponentProps, "ref"> & { "data-editing"?: MathEditMode | undefined };

/**
 * What an equation shows, and its state as `data-*`. The source is the node's text, in
 * `[data-slot=math-source]`: hidden, except while it is edited in place. The rendered equation is
 * `[data-slot=math-render]`: hidden while an inline equation is edited in place, and under the
 * source of a block one, previewing it.
 * @internal
 */
function useMath({ nodeProps, children, ...props }: MathViewProps, block: boolean) {
  const say = usePhrase();
  const latex = nodeProps.node.textContent;
  const inPlace = props["data-editing"] === "in-place";
  const ready = useKatex();
  const empty = !latex.trim();
  const { part, attrs } = useNodeView();
  const own = attrs();
  const rendered = useMemo(() => (ready && !empty ? renderMath(latex, block) : null), [ready, empty, latex, block]);
  let content: ReactNode = null;
  let html: string | undefined;
  if (empty) content = <span {...part("math-placeholder")}>{block ? say("Add a TeX equation") : say("New equation")}</span>;
  // Until KaTeX is here, the source stands in.
  else if (!rendered) content = latex;
  else if (rendered.error) content = <span {...part("math-placeholder")}>{block ? rendered.error : say("Invalid equation")}</span>;
  else html = rendered.html;
  const Tag = block ? "div" : "span";
  return {
    props: {
      // An equation that can't be drawn shows its source, which breaks anywhere rather than widen the block.
      ...joinProps({ ...props, style: rendered?.error && block ? { ...props.style, overflowWrap: "anywhere" } : props.style }, own),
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
        // TeX keeps its spaces and line breaks. In a line, its own box keeps the browser's cursor
        // inside the source at either end.
        {...part("math-source", { whiteSpace: "pre-wrap", ...(inPlace && !block ? { display: "inline-block" } : {}) })}
        ref={nodeProps.contentDOMRef}
        hidden={!inPlace}
        spellCheck={false}
      >
        {children}
      </Tag>
    ),
    // KaTeX's markup carries MathML, the equation's accessible name.
    render: (
      <Tag
        // KaTeX lays out its own spacing; the text's kept spaces would add to it.
        {...part("math-render", { whiteSpace: "normal" })}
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

/**
 * Inline math, rendered with KaTeX. Unstyled: `[data-node=math-inline]`, with `data-empty`,
 * `data-editing` (`"popover"` or `"in-place"`) and `data-invalid`, and `data-loading` while KaTeX
 * loads, when it shows its source; with nothing to render it holds a `[data-slot=math-placeholder]`.
 */
export const MathInlineView = forwardRef<HTMLSpanElement, NodeViewComponentProps>(function MathInlineView(all, ref) {
  const { props, source, render } = useMath(all, false);
  return (
    <span {...props} ref={ref} data-node="math-inline">
      {render}
      {source}
    </span>
  );
});

/** Block math, rendered with KaTeX in display mode, its preview under its source while edited in place. Unstyled: `[data-node=math-block]`, with the same states. */
export const MathBlockView = forwardRef<HTMLDivElement, NodeViewComponentProps>(function MathBlockView(all, ref) {
  const { props, source, render } = useMath(all, true);
  return (
    <div {...props} ref={ref} data-node="math-block">
      {source}
      {render}
    </div>
  );
});

/** `math()` from the root entry, drawn with React (`math.views`). */
export function math(options: MathOptions = {}): Extension {
  return [baseMath(options), math.views];
}

/**
 * Equations rendered with KaTeX, previewing the source as it is edited; edited in place, the source
 * shows in the line. KaTeX is imported with the first equation drawn, in a chunk of its own; until
 * then an equation shows its source. Add `MathEditor`'s parts in a popover to edit them there (built on
 * `usePopup(math.editor)`), and KaTeX's stylesheet, `@editor-components/math/katex.css`.
 */
math.views = nodeComponents.of({ math_inline: MathInlineView, math_block: MathBlockView });

/** The equation open in a popover, as a popup: `math.editor` from the root entry, for `usePopup(math.editor)`. */
math.editor = baseMath.editor;
