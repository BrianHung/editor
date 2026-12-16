"use client";

import { useEditorView } from "@editor-components/react";
import { type Heading, scrollToHeading } from "@editor-components/toc";
import { useActiveHeading, useHeadings } from "@editor-components/toc/react";
import type { CSSProperties, MouseEvent } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface PageOutlineProps {
  className?: string | undefined;
  /** The outline's name, for screen readers. */
  label?: string | undefined;
  /** Fewer headings than this, and it shows nothing. Default 2. */
  minHeadings?: number | undefined;
  /** A positioned box to draw it in, such as the one around the page's scrolling area; by default, where it is. */
  container?: HTMLElement | null | undefined;
}

const outlineDepth = (depth: number): CSSProperties & { "--outline-depth": number } => ({ "--outline-depth": depth });
/**
 * The page's headings at its right edge: a short line for each, longer for larger headings, the one
 * being read lit. Pointing at the lines, or tabbing to them, opens the list of headings; a click
 * scrolls to one. The lines are drawn for the eye only; the list is a `<nav>` of links, in the tab
 * order whether open or not. It sits at the top right of its positioned box, or of `container`.
 * Needs `defineTableOfContents`. Styled by the --editor-outline-* tokens.
 */
export function PageOutline({ className, label = "Outline", minHeadings = 2, container }: PageOutlineProps) {
  const view = useEditorView();
  const list = useHeadings();
  const active = useActiveHeading({ headings: list });
  if (list.length < minHeadings) return null;
  const min = Math.min(...list.map((h) => h.level));
  const go = (heading: Heading) => (event: MouseEvent) => {
    event.preventDefault();
    if (!view) return;
    view.focus();
    scrollToHeading(heading)(view.state, view.dispatch);
  };
  const outline = (
    <div data-slot="page-outline" className={cn("group/outline absolute top-0 right-0 z-10", className)}>
      <div aria-hidden className="flex w-14 flex-col items-end gap-3 pr-5 pb-3">
        {list.map((heading, i) => (
          <span
            key={heading.id ?? i}
            data-active={heading === active ? "" : undefined}
            className="h-0.5 rounded-full bg-[var(--editor-outline-line,var(--editor-placeholder,var(--editor-muted)))] transition-[background-color,box-shadow] duration-200 data-active:bg-[var(--editor-outline-line-active,var(--editor-foreground))] data-active:shadow-(--editor-outline-line-glow)"
            style={{ width: Math.max(4, 16 - 4 * (heading.level - min)) }}
          />
        ))}
      </div>
      <nav
        aria-label={label}
        className={cn(
          "pointer-events-none absolute -top-2.5 right-1 max-h-[70vh] w-58 translate-x-2.5 overflow-y-auto rounded-[var(--editor-outline-radius,var(--editor-menu-radius))] bg-[var(--editor-outline-background,var(--editor-menu-background))] px-3 pt-3 pb-3 opacity-0 shadow-[var(--editor-outline-shadow,var(--editor-menu-shadow))]",
          "transition-[opacity,translate] duration-200 ease-out motion-reduce:transition-none",
          "group-focus-within/outline:pointer-events-auto group-focus-within/outline:translate-x-0 group-focus-within/outline:opacity-100",
          "group-hover/outline:pointer-events-auto group-hover/outline:translate-x-0 group-hover/outline:opacity-100",
        )}
      >
        <ol className="m-0 list-none p-0">
          {list.map((heading, i) => (
            <li key={heading.id ?? i}>
              <a
                href={heading.id ? `#${heading.id}` : "#"}
                aria-current={heading === active ? "location" : undefined}
                onClick={go(heading)}
                style={outlineDepth(heading.level - min)}
                className="block rounded-[4px] py-1 ps-[calc(4px+var(--outline-depth)*12px)] pe-1 text-[color:var(--editor-outline-foreground,var(--editor-muted))] text-[13px] leading-[1.3] no-underline transition-colors duration-150 hover:text-[color:var(--editor-outline-hover-foreground,var(--editor-foreground))] hover:bg-(--editor-outline-hover-background) focus-visible:outline-2 focus-visible:outline-(--editor-accent) aria-[current=location]:text-[color:var(--editor-outline-active-foreground,var(--editor-accent))]"
              >
                <span className="line-clamp-2">{heading.text}</span>
              </a>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );
  return container ? createPortal(outline, container) : outline;
}
