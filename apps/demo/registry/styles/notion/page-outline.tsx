// notion's copy of registry/page-outline.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { useEditorState, useEditorView, usePhrase } from "@editor-components/react";
import { type HeadingEntry, tableOfContents } from "@editor-components/table-of-contents";
import { useActiveHeading } from "@editor-components/table-of-contents/react";
import type { ComponentProps, MouseEvent } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export interface PageOutlineProps extends Omit<ComponentProps<"div">, "children"> {
  /** The outline's name, for screen readers. */
  label?: string | undefined;
  /** Fewer headings than this, and it shows nothing. Default 2. */
  minHeadings?: number | undefined;
  /** A positioned box to draw it in, such as the one around the page's scrolling area; by default, where it is. */
  container?: HTMLElement | null | undefined;
}

/** A heading's line, by how far it sits under the largest: 16px, then 4px shorter a level, down to 4px. */
const lineWidth = ["w-4", "w-3", "w-2", "w-1"];
/** A heading's link, indented 12px a level past the first. */
const linkIndent = ["ps-1", "ps-4", "ps-7", "ps-10", "ps-13", "ps-16"];
const at = (scale: string[], depth: number) => scale[Math.min(depth, scale.length - 1)];
/**
 * The page's headings at its right edge: a short line for each, longer for larger headings, the one
 * being read lit. Pointing at the lines, or tabbing to them, opens the list of headings; a click
 * scrolls to one. The lines are drawn for the eye only; the list is a `<nav>` of links, in the tab
 * order whether open or not. It sits at the top right of its positioned box, or of `container`.
 * Needs `tableOfContents`. Its lines are `--muted-foreground`, the heading being read's `--foreground`.
 */
export function PageOutline({ className, label, minHeadings = 2, container, ...props }: PageOutlineProps) {
  const view = useEditorView();
  const say = usePhrase();
  const list = useEditorState(tableOfContents.headingsOf);
  const active = useActiveHeading({ headings: list });
  if (list.length < minHeadings) return null;
  const min = Math.min(...list.map((h) => h.level));
  const go = (heading: HeadingEntry) => (event: MouseEvent) => {
    event.preventDefault();
    if (!view) return;
    view.focus();
    tableOfContents.scrollTo(heading)(view.state, view.dispatch);
  };
  const outline = (
    <div data-slot="page-outline" className={cn("group/outline absolute top-0 right-0 z-10", className)} {...props}>
      <div aria-hidden data-slot="page-outline-lines" className="flex w-14 flex-col items-end gap-3 pr-5 pb-3">
        {list.map((heading, i) => (
          <span
            key={heading.id ?? i}
            data-slot="page-outline-line"
            data-active={heading === active ? "" : undefined}
            className={cn(
              at(lineWidth, heading.level - min),
              "h-0.5 rounded-full transition-[background-color,box-shadow] duration-200 data-active:shadow-none bg-destructive/13 dark:bg-amber-50/30.5 data-active:bg-foreground/98 dark:data-active:bg-primary-foreground/81 data-active:[box-shadow:0_0_3px_transparent] dark:data-active:[box-shadow:0_0_3px_--alpha(var(--primary-foreground)/81%)]",
            )}
          />
        ))}
      </div>
      <nav
        data-slot="page-outline-nav"
        aria-label={label ?? say("Outline")}
        className={cn(
          "pointer-events-none absolute -top-2.5 right-1 max-h-[70vh] w-58 translate-x-2.5 overflow-y-auto px-3 pt-3 pb-3 opacity-0 shadow-[0_20px_24px_0_--alpha(var(--foreground)/5%),_0_5px_8px_0_--alpha(var(--foreground)/2.5%),_0_0_0_1px_--alpha(var(--foreground)/7%)] dark:shadow-[0_0_0_1px_var(--border),_0_14px_28px_-6px_--alpha(var(--background)/20%),_0_2px_4px_-1px_--alpha(var(--background)/12%)] rounded-[14px] bg-background",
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
                data-slot="page-outline-link"
                onClick={go(heading)}
                className={cn(
                  at(linkIndent, heading.level - min),
                  "block py-1 pe-1 no-underline transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary aria-[current=location]:text-primary rounded-[6px] text-foreground/65 text-[length:13px] hover:bg-accent dark:hover:bg-orange-50/8.5 [&[aria-current=location]]:text-primary leading-[1.3]",
                )}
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
