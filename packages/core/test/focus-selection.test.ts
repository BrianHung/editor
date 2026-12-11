// @vitest-environment jsdom
import { Schema } from "prosemirror-model";
import { EditorState, TextSelection } from "prosemirror-state";
import { EditorView } from "prosemirror-view";
import { expect, test } from "vitest";

const schema = new Schema({ nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*", toDOM: () => ["p", 0] }, text: {} } });

/**
 * Holds `selectionchange` back from the view until the returned release, as a busy browser does: it runs
 * a key's default action at once, but the event that reports the new selection waits its turn behind
 * timers already due.
 */
function holdSelectionChange(): () => void {
  let held = false;
  const hold = (event: Event) => {
    event.stopImmediatePropagation();
    held = true;
  };
  document.addEventListener("selectionchange", hold, { capture: true });
  return () => {
    document.removeEventListener("selectionchange", hold, { capture: true });
    if (held) document.dispatchEvent(new Event("selectionchange"));
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

// prosemirror-view before 1.42.9 wrote its own selection back 20ms after focus whenever the browser's
// differed, so a key that moved the selection in that time was undone before the view read it.
test("a selection made from the keyboard just after the text takes focus back is kept", async () => {
  const doc = schema.node("doc", null, [schema.node("paragraph", null, schema.text("Escape the card"))]);
  const mount = document.body.appendChild(document.createElement("div"));
  // jsdom focuses only what has a tabindex.
  const view = new EditorView(mount, {
    state: EditorState.create({ doc, selection: TextSelection.create(doc, 1, 16) }),
    attributes: { tabindex: "0" },
  });
  const toolbar = document.body.appendChild(document.createElement("button"));
  view.focus();
  await settle();

  // Into a toolbar and, with Escape, back to the text.
  toolbar.focus();
  view.focus();

  // Shift+ArrowLeft on a busy page: the browser moves the selection, and the view hears of it only after
  // its focus handler's timer (20ms) has run.
  const selection = document.getSelection();
  const text = view.dom.querySelector("p")?.firstChild;
  if (!selection || !text) throw new Error("the paragraph's text and the document's selection exist");
  const release = holdSelectionChange();
  selection.extend(text, 14);
  await settle();
  release();

  expect([view.state.selection.from, view.state.selection.to]).toEqual([1, 15]);
  expect(selection.toString()).toBe("Escape the car");
  view.destroy();
  mount.remove();
  toolbar.remove();
});
