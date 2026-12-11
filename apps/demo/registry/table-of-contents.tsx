"use client";

import { resolveColor } from "@editor-components/extensions/color";
import type { NodeViewComponentProps } from "@editor-components/react";
import { defineTableOfContentsViews, useTableOfContents } from "@editor-components/toc/react";
import { type CSSProperties, forwardRef } from "react";
import { cn } from "@/lib/utils";

/**
 * A table of contents block: a link to each heading, indented by its depth and underlined, that
 * scrolls to it. With no headings, a line that says how to make one. Styled by the --editor-toc-*
 * tokens; a block color (`setTableOfContentsColor`), a palette's name or a CSS color, colors its text.
 */
export const TableOfContents = forwardRef<HTMLElement, NodeViewComponentProps>(function TableOfContents(
  { nodeProps: _block, children: _, className, ...props },
  ref,
) {
  const toc = useTableOfContents();
  const style = toc.color ? ({ ...props.style, color: resolveColor(toc.color, "color") } as CSSProperties) : props.style;
  return (
    <nav
      {...props}
      ref={ref}
      style={style}
      aria-label={toc.labels.label}
      contentEditable={false}
      data-node="table_of_contents"
      data-empty={toc.headings.length ? undefined : ""}
      className={cn(
        "my-1 rounded-[4px] py-1 text-(length:--editor-toc-font-size) leading-[1.3]",
        !toc.color && "text-[color:var(--editor-toc-foreground,var(--editor-muted))]",
        "[&.ProseMirror-selectednode]:bg-(--editor-toc-target-background)",
        className,
      )}
    >
      {toc.headings.length ? (
        <div data-slot="toc-list">
          {toc.headings.map((heading) => (
            <a
              key={heading.id ?? heading.pos}
              {...toc.getLinkProps(heading)}
              className="block cursor-pointer truncate px-0.5 py-1.5 hover:bg-[var(--editor-toc-hover,var(--editor-menu-highlight))]"
            >
              <span
                data-slot="toc-link-text"
                className="ms-[calc(var(--editor-toc-depth)*var(--editor-toc-indent))] bg-[linear-gradient(var(--editor-toc-underline),var(--editor-toc-underline))] bg-bottom bg-repeat-x bg-size-[100%_1px]"
              >
                {heading.text}
              </span>
            </a>
          ))}
        </div>
      ) : (
        <p data-slot="toc-empty" className="m-0 px-0.5 py-[3px]">
          {toc.labels.empty}
        </p>
      )}
    </nav>
  );
});

/** Draws the `table_of_contents` block with `TableOfContents`. Add with `defineTableOfContents()`. */
export function defineTableOfContentsBlock() {
  return defineTableOfContentsViews({ component: TableOfContents });
}
