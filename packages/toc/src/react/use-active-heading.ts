import { addTransactionListener } from "@editor-components/core/binding";
import { isDOMElement } from "@editor-components/core/internal";
import { scrollerOf } from "@editor-components/extensions/scroller";
import { useEditorView } from "@editor-components/react";
import { type Heading, tableOfContents } from "@editor-components/toc";
import { useEffect, useState } from "react";

/** Options for `useActiveHeading`. */
export interface UseActiveHeadingOptions {
  /** The headings to watch, from `useHeadings()`. */
  headings: readonly Heading[];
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
export function useActiveHeading({ headings: list, line = 1 / 3 }: UseActiveHeadingOptions): Heading | null {
  const view = useEditorView();
  const [index, setIndex] = useState(-1);
  useEffect(() => {
    const win = view?.dom.ownerDocument.defaultView;
    if (!view || !list.length || !win?.IntersectionObserver) return;
    // Where each heading is now: the list stays the same while typing moves them.
    const elementOf = (h: Heading) => {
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
