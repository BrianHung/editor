// How a review is drawn: each change's decorations, from its base and the change.
import { DOMSerializer, type Node } from "prosemirror-model";
import { Decoration, DecorationSet, type EditorView } from "prosemirror-view";
import type { ReviewChange, ReviewRange, TextChange } from "./diff";

/** A widget's `toDOM`: `base`'s content over `range`, drawn with its schema and not editable, with `attrs`. */
function drawRemoved(base: Node, range: ReviewRange, inline: boolean, attrs: Record<string, string>) {
  return (view: EditorView) => {
    // The view's own document, so it works in an iframe.
    const { ownerDocument } = view.dom;
    const el = ownerDocument.createElement(inline ? "span" : "div");
    const { content } = base.slice(range.from, range.to);
    el.append(DOMSerializer.fromSchema(base.type.schema).serializeFragment(content, { document: ownerDocument }));
    el.contentEditable = "false";
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    return el;
  };
}

/**
 * A name for each of the base's blocks, by identity: the base a change is accepted into shares its
 * unchanged blocks with the one before, so a removed block keeps its name when its change is renamed.
 */
const blockNames = new WeakMap<Node, number>();
let named = 0;
function blockName(node: Node): number {
  let name = blockNames.get(node);
  if (name === undefined) blockNames.set(node, (name = ++named));
  return name;
}

/**
 * A removed block, as a widget where it was. Its key names the change and the base's block, since
 * an index-made id moves to another block when one before it is accepted: a widget is never kept
 * for a block it doesn't show.
 */
function removedBlock(base: Node, change: ReviewChange): Decoration {
  const attrs = { "data-review": "deleted", "data-review-id": change.id };
  const block = base.nodeAt(change.before.from);
  const key = `${change.id}@${block ? blockName(block) : 0}`;
  return Decoration.widget(change.after.from, drawRemoved(base, change.before, false, attrs), { change: change.id, side: -1, key, ignoreSelection: true });
}

/** A changed block's text: added words marked, removed ones as widgets keyed by what they show. */
function textDecoration(base: Node, change: ReviewChange, text: TextChange): Decoration {
  const spec = { change: change.id };
  if (text.kind === "inserted") return Decoration.inline(text.after.from, text.after.to, { "data-review-text": "inserted" }, spec);
  const words = base.textBetween(text.before.from, text.before.to);
  const key = `${change.id}@${text.after.from}:${words}`;
  return Decoration.widget(text.after.from, drawRemoved(base, text.before, true, { "data-review-text": "deleted" }), {
    ...spec,
    side: -1,
    key,
    ignoreSelection: true,
  });
}

/** One change's decorations, each with the change's id in its spec. */
export function decorate(base: Node, change: ReviewChange): Decoration[] {
  if (change.kind === "deleted") return [removedBlock(base, change)];
  const block = Decoration.node(change.after.from, change.after.to, { "data-review": change.kind, "data-review-id": change.id }, { change: change.id });
  return [block, ...change.text.map((text) => textDecoration(base, change, text))];
}

/** Every change's decorations, over `doc`. */
export const decorateAll = (doc: Node, base: Node, changes: readonly ReviewChange[]): DecorationSet =>
  DecorationSet.create(
    doc,
    changes.flatMap((change) => decorate(base, change)),
  );
