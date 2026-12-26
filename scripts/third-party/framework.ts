// A UI framework of a package's own: what draws a node or a mark, declared in `ComponentTypes`, so
// `nodeComponents` takes its components and `resolveExtension` hands them back as that.
import type { Mark, Node } from "prosemirror-model";

declare module "@editor-components/core/binding" {
  interface ComponentTypes {
    node: (node: Node, ownerDocument: Document) => HTMLElement;
    mark: (mark: Mark, ownerDocument: Document) => HTMLElement;
  }
}
