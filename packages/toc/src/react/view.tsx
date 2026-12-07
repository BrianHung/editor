import { type Heading, headings, type ScrollToHeadingOptions, scrollToHeading, tableOfContentsAttrsOf } from "@editor-components/toc";
import { resolveColor } from "@editor-components/extensions/color";
import { type NodeViewComponentProps, useEditorState, useEditorView } from "@editor-components/react";
import { useStopEvent } from "@handlewithcare/react-prosemirror";
import { createContext, type CSSProperties, forwardRef, type MouseEvent, useCallback, useContext } from "react";

/** How far a link sits in, as `--editor-toc-depth`. */
const depthStyle = (depth: number): CSSProperties & { "--editor-toc-depth": number } => ({ "--editor-toc-depth": depth });

/** The words a table of contents says. */
export interface TableOfContentsLabels {
  /** Its name, for screen readers. */
  label: string;
  /** What it shows while the document has no headings. */
  empty: string;
}

/** The English labels. */
export const defaultTableOfContentsLabels: TableOfContentsLabels = {
  label: "Table of contents",
  empty: "Add headings to create a table of contents.",
};

/** Other words for a table of contents: wrap the editor in `<TableOfContentsLabels.Provider value={…}>`. */
export const TableOfContentsLabels = createContext<TableOfContentsLabels>(defaultTableOfContentsLabels);

/** The document's headings, redrawn only when one of them changes. */
export function useHeadings(): readonly Heading[] {
  return useEditorState(headings);
}

/** A table of contents block's state, from `useTableOfContents`. */
export interface UseTableOfContents {
  headings: readonly Heading[];
  /** The smallest level among them, which is drawn flush: a heading's depth is `level - minLevel`. */
  minLevel: number;
  /** The block's text color as stored (a palette's name or a CSS color), or null. */
  color: string | null;
  labels: TableOfContentsLabels;
  /** Props for a heading's link: its `href`, its depth as `--editor-toc-depth`, and a click that scrolls to it. */
  getLinkProps: (heading: Heading) => {
    href: string;
    "data-slot": "toc-link";
    "data-level": number;
    style: CSSProperties;
    onClick: (event: MouseEvent) => void;
  };
}

/**
 * A table of contents block's state, for a view of your own: the headings, and props for each one's
 * link. Clicking a link runs `scrollToHeading`. The links take their own pointer events, so a click
 * on one doesn't select the block.
 */
export function useTableOfContents({ node }: NodeViewComponentProps["nodeProps"], options?: ScrollToHeadingOptions): UseTableOfContents {
  const view = useEditorView();
  const list = useHeadings();
  const labels = useContext(TableOfContentsLabels);
  useStopEvent((_view, event) => event.target instanceof Element && !!event.target.closest("[data-slot=toc-link]"));
  const minLevel = list.reduce((min, h) => Math.min(min, h.level), Number.POSITIVE_INFINITY);
  const getLinkProps = useCallback(
    (heading: Heading) => ({
      href: heading.id ? `#${heading.id}` : "#",
      "data-slot": "toc-link" as const,
      "data-level": heading.level,
      style: depthStyle(heading.level - minLevel),
      onClick: (event: MouseEvent) => {
        event.preventDefault();
        if (view) scrollToHeading(heading.id ?? heading.pos, options)(view.state, view.dispatch, view);
      },
    }),
    [view, minLevel, options],
  );
  return { headings: list, minLevel, color: tableOfContentsAttrsOf(node).color, labels, getLinkProps };
}

/**
 * A table of contents: a `<nav>` of links, one to each heading, indented by its depth, or a line
 * saying how to make one. Unstyled: `[data-table-of-contents]` has `data-empty` and the block's
 * `data-color`, with the color as its `style`; inside are `[data-slot=toc-list]`, `[data-slot=toc-link]` with `data-level` and
 * `--editor-toc-depth`, and `[data-slot=toc-empty]`.
 */
export const TableOfContentsView = forwardRef<HTMLElement, NodeViewComponentProps>(function TableOfContentsView({ nodeProps, children: _, ...props }, ref) {
  const toc = useTableOfContents(nodeProps);
  return (
    <nav
      {...props}
      ref={ref}
      aria-label={toc.labels.label}
      contentEditable={false}
      data-table-of-contents=""
      data-color={toc.color ?? undefined}
      style={toc.color ? { ...props.style, color: resolveColor(toc.color, "color") } : props.style}
      data-empty={toc.headings.length ? undefined : ""}
    >
      {toc.headings.length ? (
        <div data-slot="toc-list">
          {toc.headings.map((heading) => (
            <a key={heading.id ?? heading.pos} {...toc.getLinkProps(heading)}>
              {heading.text}
            </a>
          ))}
        </div>
      ) : (
        <p data-slot="toc-empty">{toc.labels.empty}</p>
      )}
    </nav>
  );
});
