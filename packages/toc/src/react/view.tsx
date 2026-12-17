import { resolveColor } from "@editor-components/extensions/color";
import { type NodeViewComponentProps, usePhrase } from "@editor-components/react";
import type { Heading } from "@editor-components/toc";
import { forwardRef } from "react";
import { type UseTableOfContentsOptions, useTableOfContents } from "./use-table-of-contents";

/** `TableOfContentsView`'s props: a node view's, and which headings it lists. */
export interface TableOfContentsViewProps extends NodeViewComponentProps {
  /** Passed to `useTableOfContents`: a `filter`, say. `tableOfContents.views({ filter })` gives it. */
  options?: UseTableOfContentsOptions | undefined;
}

/**
 * A table of contents: a `<nav>` of links, one to each heading, indented by its depth, or a line
 * saying how to make one. `@editor-components/toc/styles.css` draws it from the `--editor-toc-*`
 * tokens. `[data-node=table_of_contents]` has `data-empty` and the block's `data-color`, with the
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
export function filteredTableOfContentsView(filter: (heading: Heading) => boolean) {
  const options = { filter };
  // biome-ignore lint/correctness/noComponentHookFactories: made once, with the extension, never in a render.
  return forwardRef<HTMLElement, NodeViewComponentProps>(function FilteredTableOfContentsView(props, ref) {
    return <TableOfContentsView {...props} ref={ref} options={options} />;
  });
}
