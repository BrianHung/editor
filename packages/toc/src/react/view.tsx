import { resolveColor } from "@editor-components/extensions/color";
import type { NodeViewComponentProps } from "@editor-components/react";
import { type ComponentType, forwardRef } from "react";
import { TableOfContentsBlock, useTableOfContents } from "./use-table-of-contents";

/**
 * A table of contents: a `<nav>` of links, one to each heading, indented by its depth, or a line
 * saying how to make one. Unstyled: `[data-table-of-contents]` has `data-empty` and the block's
 * `data-color`, with the color as its `style`; inside are `[data-slot=toc-list]`, `[data-slot=toc-link]` with `data-level` and
 * `--editor-toc-depth`, and `[data-slot=toc-empty]`.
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

/** Each view with the block it draws in context, for `useTableOfContents`; one per component, so it keeps its identity. */
const provided = new WeakMap<ComponentType<NodeViewComponentProps>, ComponentType<NodeViewComponentProps>>();

/** @internal */
export function withBlock(View: ComponentType<NodeViewComponentProps>): ComponentType<NodeViewComponentProps> {
  let wrapped = provided.get(View);
  if (!wrapped) {
    wrapped = forwardRef<unknown, Omit<NodeViewComponentProps, "ref">>(function TableOfContents(props, ref) {
      return (
        <TableOfContentsBlock.Provider value={props.nodeProps}>
          <View {...props} ref={ref} />
        </TableOfContentsBlock.Provider>
      );
    });
    provided.set(View, wrapped);
  }
  return wrapped;
}
