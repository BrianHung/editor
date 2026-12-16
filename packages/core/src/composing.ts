import { keydownHandler } from "prosemirror-keymap";
import { type Command, Plugin } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { safari } from "./platform";

/** Whether the IME has the key: while composing, and keyCode 229, which browsers send for the keys an IME takes. */
const imeKey = (event: KeyboardEvent) => event.isComposing || event.keyCode === 229;

/** The keys Safari sent first after a composition ended: each commits the composed text. */
const commits = new WeakSet<Event>();
const watched = new WeakSet<Document>();

/**
 * Watch `doc` for the key Safari sends first, within 500ms, after `compositionend`. That key, an
 * Enter more often than not, commits the composed text, so it is the IME's, as prosemirror-view
 * decides for the editor's own text. The mark is made in the capture phase, before any handler
 * asks, so every handler that asks of the same event gets the same answer. A field that takes
 * keys of its own watches as its first key arrives, which is a composition's first key or earlier.
 */
export function watchCompositions(doc: Document): void {
  if (watched.has(doc)) return;
  watched.add(doc);
  let endedAt = Number.NEGATIVE_INFINITY;
  doc.addEventListener("compositionend", (event) => (endedAt = event.timeStamp), true);
  doc.addEventListener(
    "keydown",
    (event) => {
      if (safari && event.timeStamp - endedAt < 500) commits.add(event);
      endedAt = Number.NEGATIVE_INFINITY;
    },
    true,
  );
}

/**
 * Whether a key belongs to an IME composition, from the event alone: what a text field of its own
 * (a link's, an equation's) asks before it acts on Enter. Yes while composing, for keyCode 229, and
 * for Safari's committing key in a document `watchCompositions` watches. The answer depends on the
 * event only, so the app's handler and the part's agree.
 */
export const isComposingKey = (event: KeyboardEvent): boolean => imeKey(event) || commits.has(event);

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
