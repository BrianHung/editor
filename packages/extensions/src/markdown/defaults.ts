import { defaultMarkdownSerializer } from "prosemirror-markdown";

/* prosemirror-markdown's own writers, for the nodes and marks it has them for. */

export function defaultNodeWriter(name: string) {
  const write = defaultMarkdownSerializer.nodes[name];
  if (!write) throw new RangeError(`prosemirror-markdown has no writer for the node "${name}"`);
  return write;
}

export function defaultMarkWriter(name: string) {
  const write = defaultMarkdownSerializer.marks[name];
  if (!write) throw new RangeError(`prosemirror-markdown has no writer for the mark "${name}"`);
  return write;
}
