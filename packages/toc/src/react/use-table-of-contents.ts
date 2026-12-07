import { type Heading, headings, type ScrollToHeadingOptions, scrollToHeading, tableOfContentsAttrsOf } from "@editor-components/toc";
import { type NodeViewComponentProps, useEditorState, useEditorView } from "@editor-components/react";
import { useStopEvent } from "@handlewithcare/react-prosemirror";
import { createContext, type CSSProperties, type MouseEvent, useCallback, useContext } from "react";
import { TableOfContentsLabels } from "./labels";

/** How far a link sits in, as `--editor-toc-depth`. */
const depthStyle = (depth: number): CSSProperties & { "--editor-toc-depth": number } => ({ "--editor-toc-depth": depth });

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

/** The block a view draws, from `defineTableOfContentsViews`. */
export const TableOfContentsBlock = createContext<NodeViewComponentProps["nodeProps"] | null>(null);

/**
 * The state of the table of contents block whose view this is in, for a view of your own: the
 * headings, and props for each one's link. Clicking a link runs `scrollToHeading`. The links take
 * their own pointer events, so a click on one doesn't select the block.
 */
export function useTableOfContents(options?: ScrollToHeadingOptions): UseTableOfContents {
  const block = useContext(TableOfContentsBlock);
  if (!block) throw new Error("useTableOfContents must be inside a table of contents' view (defineTableOfContentsViews).");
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
  return { headings: list, minLevel, color: tableOfContentsAttrsOf(block.node).color, labels, getLinkProps };
}
