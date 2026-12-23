import { createState, parseContent, plugin, union } from "@editor-components/core";
import { filterDispatch } from "@editor-components/core/binding";

import { basicSetup } from "@editor-components/basic";
import { EditorView } from "prosemirror-view";
import { prosemirrorToYXmlFragment, ySyncPlugin } from "y-prosemirror";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } from "y-protocols/awareness";
import * as Y from "yjs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { collaborationCursors } from "../src";
import { yjsSync } from "../src/yjs";

const views: EditorView[] = [];
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  for (const view of views.splice(0)) {
    view.destroy();
    view.dom.parentElement?.remove();
  }
  vi.useRealTimers();
});

/**
 * Ada's editor on a Yjs document, and Bob on a copy of it with no editor: his awareness is passed
 * to hers as a provider would, so his cursor is only what he sets.
 */
async function peers(content: string) {
  const [mine, theirs] = [new Y.Doc(), new Y.Doc()];
  prosemirrorToYXmlFragment(parseContent(createState(basicSetup()).schema, content), theirs.getXmlFragment("prosemirror"));
  Y.applyUpdate(mine, Y.encodeStateAsUpdate(theirs));
  const [ada, bob] = [new Awareness(mine), new Awareness(theirs)];
  bob.on("update", ({ added, updated, removed }: Record<"added" | "updated" | "removed", number[]>) =>
    applyAwarenessUpdate(ada, encodeAwarenessUpdate(bob, [...added, ...updated, ...removed]), "peer"),
  );
  // In the page: a caret marks itself idle only while it is drawn.
  const view = new EditorView(document.body.appendChild(document.createElement("div")), {
    state: createState(
      union(
        basicSetup(),
        plugin.of(ySyncPlugin(mine.getXmlFragment("prosemirror"))),
        yjsSync.cursors({ awareness: ada, user: { name: "Ada", color: "#2383e2" }, idleAfter: 1000 }),
      ),
    ),
    dispatchTransaction(this: EditorView, tr) {
      const next = filterDispatch(this.state, tr);
      if (next) this.updateState(this.state.apply(next));
    },
  });
  views.push(view);
  bob.setLocalStateField("user", { name: "Bob", color: "#e03e3e" });
  // y-prosemirror's binding renders on a timeout, and the list of who is here follows in a microtask.
  await vi.runOnlyPendingTimersAsync();
  /** Bob's cursor at `offset` in the first paragraph's text. */
  const point = async (offset: number) => {
    const paragraph = theirs.getXmlFragment("prosemirror").get(0);
    const text = paragraph instanceof Y.XmlElement ? paragraph.get(0) : null;
    if (!(text instanceof Y.XmlText)) throw new Error("No text to point at");
    const at = Y.relativePositionToJSON(Y.createRelativePositionFromTypeIndex(text, offset));
    bob.setLocalStateField("cursor", { anchor: at, head: at });
    await vi.advanceTimersByTimeAsync(0);
  };
  const caret = () => view.dom.querySelector("[data-slot=collaborator-caret]");
  return { view, bob, point, caret };
}

test("yjsSync.cursors lists people, draws carets, hides resting names", async () => {
  // yjsSync.cursors lists who is here, draws their caret with their name where they point, and hides the name while they rest
  const { view, point, caret } = await peers("<p>hello</p>");
  expect(collaborationCursors.collaboratorsOf(view.state)?.map((c) => c.name)).toEqual(["Bob"]);
  expect(caret()).toBeNull();
  await point(2);
  expect(caret()?.textContent).toContain("Bob");
  expect(caret()?.previousSibling?.textContent).toBe("he");
  expect(caret()?.hasAttribute("data-idle")).toBe(false);
  await vi.advanceTimersByTimeAsync(1000);
  expect(caret()?.hasAttribute("data-idle")).toBe(true);
  await point(4);
  expect(caret()?.previousSibling?.textContent).toBe("hell");
  expect(caret()?.hasAttribute("data-idle")).toBe(false);
});

test("yjsSync.cursors: a leaving person takes their caret and entry", async () => {
  const { view, bob, point, caret } = await peers("<p>hello</p>");
  await point(2);
  expect(caret()).not.toBeNull();
  bob.setLocalState(null);
  await vi.advanceTimersByTimeAsync(0);
  expect(caret()).toBeNull();
  expect(collaborationCursors.collaboratorsOf(view.state)).toEqual([]);
});
