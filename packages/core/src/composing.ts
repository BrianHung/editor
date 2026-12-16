import { keydownHandler } from "prosemirror-keymap";
import { type Command, Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { isDOMNode } from "./dom";
import { safari } from "./platform";

/** Whether the IME has the key: while composing, and keyCode 229, which browsers send for the keys an IME takes. */
const imeKey = (event: KeyboardEvent) => event.isComposing || event.keyCode === 229;

/** When a composition last ended in each document. */
const endedAt = new WeakMap<Document, number>();

/**
 * Watch `doc` for the end of a composition. Its first key is 229 or `isComposing`, so a field
 * that asks of every key starts watching before the composition can end.
 */
function watch(doc: Document) {
  if (endedAt.has(doc)) return;
  endedAt.set(doc, -1e8);
  doc.addEventListener("compositionend", (event) => endedAt.set(doc, event.timeStamp), true);
}

/**
 * Whether a key belongs to an IME composition, from the event alone: what a text field of its own
 * (a link's, an equation's) asks before it acts on Enter. Yes while composing, for keyCode 229,
 * and, as prosemirror-view decides for its own text, for the first key Safari sends within 500ms
 * after `compositionend`: the Enter that commits the text, never the field's to take. Ask it of
 * every key, so the end is seen.
 */
export function isComposingKey(event: KeyboardEvent): boolean {
  const doc = isDOMNode(event.target) ? event.target.ownerDocument : null;
  if (doc) watch(doc);
  if (imeKey(event)) return true;
  if (!safari || !doc || Math.abs(event.timeStamp - (endedAt.get(doc) ?? -1e8)) >= 500) return false;
  // Once: a second Enter is the field's.
  endedAt.set(doc, -1e8);
  return true;
}

/**
 * Whether a key in the editor's text belongs to an IME composition: while the view composes, and
 * for the keys the IME has. Enter then is the IME's, never a split, a send or a pick. The key after
 * `compositionend` never reaches a handler: prosemirror-view keeps it.
 */
export const isComposing = (view: EditorView, event: KeyboardEvent): boolean => view.composing || imeKey(event);

/** prosemirror-keymap's plugin, leaving the keys of a composition to the IME. */
export function composingKeymap(bindings: Readonly<Record<string, Command>>): Plugin {
  const handle = keydownHandler(bindings);
  return new Plugin({ props: { handleKeyDown: (view, event) => !isComposing(view, event) && handle(view, event) } });
}
