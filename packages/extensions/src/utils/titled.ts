import type { Node } from "prosemirror-model";

/**
 * Whether a wrapper's first block is its title, with what follows as its children: a list item
 * (a paragraph, then anything), a flat list's item (in prosemirror-flat-list's `flatList` group) or
 * a toggle heading. A quote or callout takes any block first.
 */
export function hasTitle(wrapper: Node) {
  if (wrapper.type.isInGroup("flatList")) return true;
  const start = wrapper.type.contentMatch;
  const after = wrapper.firstChild && start.matchType(wrapper.firstChild.type);
  if (!after) return false;
  for (let i = 0; i < after.edgeCount; i++) if (!start.matchType(after.edge(i).type)) return true;
  return false;
}
