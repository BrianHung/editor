import { createState, plugin, union } from "@editor-components/core";
import { filterDispatch } from "@editor-components/core/binding";

import { basicSetup } from "@editor-components/basic";
import { LoroDoc, LoroList, LoroMap, LoroText } from "loro-crdt";
import { CursorEphemeralStore, type LoroDocType, LoroSyncPlugin } from "loro-prosemirror";
import { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { collaborationCursors } from "../src";
import { loroSync } from "../src/loro";

const views: EditorView[] = [];
afterEach(() => {
  for (const view of views.splice(0)) {
    view.destroy();
    view.dom.parentElement?.remove();
  }
  vi.useRealTimers();
});

/** A microtask and a timer turn: loro-prosemirror and the list of who is here both follow a change a little later. */
const settle = () => vi.advanceTimersByTimeAsync(0);

/**
 * Ada's editor on a Loro document, and Bob on a copy of it with no editor: his cursor store is
 * passed to hers as a provider would, so his cursor is only what he sets.
 */
async function peers(text: string) {
  vi.useFakeTimers();
  const mine: LoroDocType = new LoroDoc();
  const ada = new CursorEphemeralStore(mine.peerIdStr);
  // In the page: a caret marks itself idle only while it is drawn.
  const view = new EditorView(document.body.appendChild(document.createElement("div")), {
    state: createState(union(basicSetup(), plugin.of(LoroSyncPlugin({ doc: mine })), loroSync.cursors({ store: ada, idleAfter: 1000 }))),
    dispatchTransaction(this: EditorView, tr) {
      const next = filterDispatch(this.state, tr);
      if (next) this.updateState(this.state.apply(next));
    },
  });
  views.push(view);
  await settle();
  view.dispatch(view.state.tr.insertText(text, 1));
  await settle();
  const theirs = new LoroDoc();
  theirs.import(mine.export({ mode: "snapshot" }));
  const bob = new CursorEphemeralStore(theirs.peerIdStr);
  bob.subscribeLocalUpdates((bytes) => ada.apply(bytes));
  /** Bob's cursor at `offset` in the first paragraph's text. */
  const point = async (offset: number) => {
    const paragraph = theirs.getMap("doc").get("children");
    const first = paragraph instanceof LoroList ? paragraph.get(0) : null;
    const children = first instanceof LoroMap ? first.get("children") : null;
    const loroText = children instanceof LoroList ? children.get(0) : null;
    if (!(loroText instanceof LoroText)) throw new Error("No text to point at");
    const at = loroText.getCursor(offset);
    if (!at) throw new Error("No cursor at the offset");
    bob.setLocal({ anchor: at, focus: at, user: { name: "Bob", color: "#e03e3e" } });
    await settle();
  };
  const caret = () => view.dom.querySelector("[data-slot=collaborator-caret]");
  return { view, bob, point, caret };
}

test("loroSync.cursors lists people, draws carets, hides resting names", async () => {
  // loroSync.cursors lists who is here, draws their caret with their name where they point, and hides the name while they rest
  const { view, point, caret } = await peers("hello");
  expect(view.state.doc.textContent).toBe("hello");
  await point(2);
  expect(collaborationCursors.collaboratorsOf(view.state)?.map((c) => c.name)).toEqual(["Bob"]);
  expect(caret()?.textContent).toContain("Bob");
  expect(caret()?.previousSibling?.textContent).toBe("he");
  expect(caret()?.hasAttribute("data-idle")).toBe(false);
  await vi.advanceTimersByTimeAsync(1000);
  expect(caret()?.hasAttribute("data-idle")).toBe(true);
  await point(4);
  expect(caret()?.previousSibling?.textContent).toBe("hell");
  expect(caret()?.hasAttribute("data-idle")).toBe(false);
});
