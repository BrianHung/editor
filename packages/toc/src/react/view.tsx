import { resolveColor } from "@editor-components/extensions/color";
import type { NodeViewComponentProps } from "@editor-components/react";
import { forwardRef } from "react";
import { useTableOfContents } from "./use-table-of-contents";

/**
 * A table of contents: a `<nav>` of links, one to each heading, indented by its depth, or a line
 * saying how to make one. `@editor-components/toc/styles.css` draws it from the `--editor-toc-*`
 * tokens. `[data-node=table_of_contents]` has `data-empty` and the block's `data-color`, with the
 * color as its `style`; inside are `[data-slot=toc-list]`, `[data-slot=toc-link]` with `data-level`
 * and `--editor-toc-depth`, its words in `[data-slot=toc-link-text]`, and `[data-slot=toc-empty]`.
 */
export const TableOfContentsView = forwardRef<HTMLElement, NodeViewComponentProps>(function TableOfContentsView(
  { nodeProps: _block, children: _, ...props },
  ref,
) {
  const toc = useTableOfContents();
  return (
    <nav
      {...props}
      ref={ref}
      aria-label={toc.labels.label}
      contentEditable={false}
      data-node="table_of_contents"
      data-color={toc.color ?? undefined}
      style={toc.color ? { ...props.style, color: resolveColor(toc.color, "color") } : props.style}
      data-empty={toc.headings.length ? undefined : ""}
    >
      {toc.headings.length ? (
        <div data-slot="toc-list">
          {toc.headings.map((heading) => (
            <a key={heading.id ?? heading.pos} {...toc.getLinkProps(heading)}>
              <span data-slot="toc-link-text">{heading.text}</span>
            </a>
          ))}
        </div>
      ) : (
        <p data-slot="toc-empty">{toc.labels.empty}</p>
      )}
    </nav>
  );
});
