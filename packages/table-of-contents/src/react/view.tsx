import { resolveColor } from "@editor-components/extensions/color";
import { type NodeViewComponentProps, usePhrase, useEditorState, useEditorView, useNodeProps } from "@editor-components/react";
import { type HeadingEntry, type ScrollToHeadingOptions, tableOfContents } from "@editor-components/table-of-contents";
import { forwardRef, type CSSProperties, type MouseEvent, useCallback, useMemo, useEffect, useState } from "react";
import { useStopEvent } from "@handlewithcare/react-prosemirror";
import { addTransactionListener } from "@editor-components/core/binding";
import { isDOMElement, scrollerOf } from "@editor-components/core";

/** How far a link sits in, as `--editor-toc-depth`. */
/** A link's depth under the shallowest heading listed, for a style to indent it by; a link stays on one line. */
const depthStyle = (depth: number): CSSProperties & { "--editor-toc-depth": number } => ({ "--editor-toc-depth": depth, whiteSpace: "nowrap" });

/** The document's headings, redrawn only when one of them changes. */
export function useHeadings(): readonly HeadingEntry[] {
  return useEditorState(tableOfContents.headingsOf);
}

/** Options for `useTableOfContents`: which headings it lists, and how a link scrolls to its heading. */
export interface UseTableOfContentsOptions extends ScrollToHeadingOptions {
  /**
   * Whether to list a heading: `(heading) => heading.level <= 3` lists the top three levels. Asked
   * again only when the headings change, so give it a stable function to keep the list the same.
   */
  filter?: ((heading: HeadingEntry) => boolean) | undefined;
}

/** A table of contents block's state, from `useTableOfContents`. */
export interface UseTableOfContents {
  /** The headings it lists, `filter`'s only, the same array until one of them changes. */
  headings: readonly HeadingEntry[];
  /** The smallest level among them, which is drawn flush: a heading's depth is `level - minLevel`. */
  minLevel: number;
  /** The block's text color as stored (a palette's name or a CSS color), or null. */
  color: string | null;
  /** Props for a heading's link: its `href`, its depth as `--editor-toc-depth`, and a click that scrolls to it. */
  getLinkProps: (heading: HeadingEntry) => {
    href: string;
    "data-slot": "toc-link";
    "data-level": number;
    style: CSSProperties;
    onClick: (event: MouseEvent) => void;
  };
}

/**
 * The state of the table of contents block whose view this is in, for a view of your own: the
 * headings (those `filter` keeps), and props for each one's link. Clicking a link runs
 * `tableOfContents.scrollTo` and focuses the text. The links take
 * their own pointer events, so a click on one doesn't select the block.
 */
export function useTableOfContents(options?: UseTableOfContentsOptions): UseTableOfContents {
  const block = useNodeProps();
  const view = useEditorView();
  const all = useHeadings();
  const filter = options?.filter;
  const list = useMemo(() => (filter ? all.filter((h) => filter(h)) : all), [all, filter]);
  useStopEvent((_view, event) => isDOMElement(event.target) && !!event.target.closest("[data-slot=toc-link]"));
  const minLevel = list.reduce((min, h) => Math.min(min, h.level), Number.POSITIVE_INFINITY);
  const getLinkProps = useCallback(
    (heading: HeadingEntry) => ({
      href: heading.id ? `#${heading.id}` : "#",
      "data-slot": "toc-link" as const,
      "data-level": heading.level,
      style: depthStyle(heading.level - minLevel),
      onClick: (event: MouseEvent) => {
        event.preventDefault();
        if (!view) return;
        view.focus();
        tableOfContents.scrollTo(heading, options)(view.state, view.dispatch);
      },
    }),
    [view, minLevel, options],
  );
  const { color } = tableOfContents.attrsOf(block.node);
  return { headings: list, minLevel, color, getLinkProps };
}

/** `TableOfContentsView`'s props: a node view's, and which headings it lists. */
export interface TableOfContentsViewProps extends NodeViewComponentProps {
  /** Passed to `useTableOfContents`: a `filter`, say. `tableOfContents.views({ filter })` gives it. */
  options?: UseTableOfContentsOptions | undefined;
}

/**
 * A table of contents: a `<nav>` of links, one to each heading, indented by its depth, or a line
 * saying how to make one. `@editor-components/table-of-contents/styles.css` draws it in
 * shadcn's variables. `[data-node=table_of_contents]` has `data-empty` and the block's `data-color`, with the
 * color as its `style`; inside are `[data-slot=toc-list]`, `[data-slot=toc-link]` with `data-level`
 * and `--editor-toc-depth`, its words in `[data-slot=toc-link-text]`, and `[data-slot=toc-empty]`.
 */
export const TableOfContentsView = forwardRef<HTMLElement, TableOfContentsViewProps>(function TableOfContentsView(
  { nodeProps: _block, children: _, options, ...props },
  ref,
) {
  const toc = useTableOfContents(options);
  const say = usePhrase();
  return (
    <nav
      {...props}
      ref={ref}
      aria-label={say("Table of contents")}
      contentEditable={false}
      data-node="table_of_contents"
      data-color={toc.color ?? undefined}
      style={toc.color ? { ...props.style, color: resolveColor(toc.color, "color") } : props.style}
      data-empty={toc.headings.length ? undefined : ""}
    >
      {toc.headings.length ? (
        <div data-slot="toc-list">
          {toc.headings.map((heading, i) => (
            <a key={heading.id ?? i} {...toc.getLinkProps(heading)}>
              <span data-slot="toc-link-text">{heading.text}</span>
            </a>
          ))}
        </div>
      ) : (
        <p data-slot="toc-empty">{say("Add headings to create a table of contents.")}</p>
      )}
    </nav>
  );
});

/** `TableOfContentsView` listing only the headings `filter` keeps, its options bound once so they stay the same object. */
export function filteredTableOfContentsView(filter: (heading: HeadingEntry) => boolean) {
  const options = { filter };
  // biome-ignore lint/correctness/noComponentHookFactories: made once, with the extension, never in a render.
  return forwardRef<HTMLElement, NodeViewComponentProps>(function FilteredTableOfContentsView(props, ref) {
    return <TableOfContentsView {...props} ref={ref} options={options} />;
  });
}

/** Options for `useActiveHeading`. */
export interface UseActiveHeadingOptions {
  /** The headings to watch, from `useHeadings()`. */
  headings: readonly HeadingEntry[];
  /**
   * How far down the scrolling box, as a fraction of its height, a heading's top must pass to become
   * the one being read. Default 1/3.
   */
  line?: number | undefined;
}

/**
 * The heading being read: the last one whose top has scrolled above a line a third of the way down
 * the editor's scrolling box, or the first while none has. Watched with an IntersectionObserver, so
 * scrolling costs nothing until a heading crosses the line.
 */
export function useActiveHeading({ headings: list, line = 1 / 3 }: UseActiveHeadingOptions): HeadingEntry | null {
  const view = useEditorView();
  const [index, setIndex] = useState(-1);
  useEffect(() => {
    const win = view?.dom.ownerDocument.defaultView;
    if (!view || !list.length || !win?.IntersectionObserver) return;
    // Where each heading is now: the list stays the same while typing moves them.
    const elementOf = (h: HeadingEntry) => {
      const pos = tableOfContents.headingPosOf(view.state, h);
      const dom = pos === null ? null : view.nodeDOM(pos);
      return isDOMElement(dom) ? dom : null;
    };
    const targets = list.map(elementOf);
    const above = new Set<number>();
    // The band is everything above the line, so a heading that crosses it in one long jump still
    // changes sides: intersecting is above, not intersecting is below.
    const observer = new win.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const i = targets.indexOf(entry.target);
          if (entry.isIntersecting) above.add(i);
          else above.delete(i);
        }
        setIndex(above.size ? Math.max(...above) : -1);
      },
      { root: scrollerOf(view.dom), rootMargin: `1000000px 0px -${Math.round((1 - line) * 100)}% 0px` },
    );
    for (const target of targets) if (target) observer.observe(target);
    // A heading redrawn (wrapped in a quote) keeps its place in the list but has a new element.
    const stop = addTransactionListener(view, () => {
      list.forEach((h, i) => {
        const old = targets[i] ?? null;
        if (old?.isConnected) return;
        const now = elementOf(h);
        if (now === old) return;
        if (old) observer.unobserve(old);
        above.delete(i);
        targets[i] = now;
        if (now) observer.observe(now);
      });
    });
    return () => {
      stop();
      observer.disconnect();
    };
  }, [view, list, line]);
  return list[index] ?? list[0] ?? null;
}
