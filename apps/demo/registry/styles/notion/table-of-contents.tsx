// notion's copy of registry/table-of-contents.tsx, written by `npm run build:styles` from it and registry/styles/notion.ts: edit those.
"use client";

import { resolveColor } from "@editor-components/extensions/color";
import { type NodeViewComponentProps, useNodeAttributes, usePhrase } from "@editor-components/react";
import { tableOfContents, useTableOfContents } from "@editor-components/table-of-contents/react";
import { cn } from "@/lib/utils";

/**
 * A table of contents block: a link to each heading, indented by its depth and underlined, that
 * scrolls to it. With no headings, a line that says how to make one. In `--muted-foreground`;
 * a block color (`tableOfContents.setColor`), a palette's name or a CSS color, colors its text.
 */
export function TableOfContents({ nodeProps, children: _, className, ...props }: NodeViewComponentProps) {
  const toc = useTableOfContents();
  const text = useNodeAttributes("table_of_contents", nodeProps.node);
  const say = usePhrase();
  const style = toc.color ? { ...props.style, color: resolveColor(toc.color, "color") } : props.style;
  return (
    <nav
      {...props}
      style={text.style ? { ...text.style, ...style } : style}
      aria-label={say("Table of contents")}
      contentEditable={false}
      data-slot="table-of-contents"
      data-node="table-of-contents"
      data-empty={toc.headings.length ? undefined : ""}
      className={cn(
        text.className,
        "my-1 py-1 text-[length:0.875em] leading-[1.3] rounded-[6px]",
        !toc.color && "text-foreground/63 dark:text-foreground/45.5 cn-table-of-contents-nav",
        "[&.ProseMirror-selectednode]:bg-[color:var(--editor-selected)]",
        className,
      )}
    >
      {toc.headings.length ? (
        <div data-slot="toc-list">
          {toc.headings.map((heading, i) => (
            <a
              key={heading.id ?? i}
              {...toc.getLinkProps(heading)}
              className="cn-table-of-contents-a block cursor-pointer truncate px-0.5 py-1.5 hover:bg-accent"
            >
              <span
                data-slot="toc-link-text"
                className="ms-[calc(var(--editor-toc-depth)*1.5rem)] bg-[linear-gradient(var(--border),var(--border))] bg-bottom bg-repeat-x bg-size-[100%_1px] [background-image:linear-gradient(--alpha(var(--destructive)/13%),--alpha(var(--destructive)/13%))] dark:[background-image:linear-gradient(--alpha(var(--color-yellow-50)/10%),--alpha(var(--color-yellow-50)/10%))]"
              >
                {heading.text}
              </span>
            </a>
          ))}
        </div>
      ) : (
        <p data-slot="toc-empty" className="m-0 px-0.5 py-0.75">
          {say("Add headings to create a table of contents.")}
        </p>
      )}
    </nav>
  );
}

/** Draws the `table_of_contents` block with `TableOfContents`. Add with `tableOfContents()`. */
export function tableOfContentsBlock() {
  return tableOfContents.views({ component: TableOfContents });
}
