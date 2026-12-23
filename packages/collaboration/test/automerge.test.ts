import * as A from "@automerge/automerge";
import { basicSchemaAdapter, pmNodeToSpans } from "@automerge/prosemirror";
import { markSpecs, nodeSpecs, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { collaborationCursors } from "../src";
import { type AutomergeCursorPresence, type AutomergePresenceEvent, type AutomergePresence, automergeSync } from "../src/automerge";

const path = ["text"];
type Text = { text: string };

/** A presence of the shape automerge-repo's has: what this peer broadcast, and peers' states to read. */
function presence(peers: Record<string, AutomergeCursorPresence>) {
  const listeners = new Set<(e: AutomergePresenceEvent) => void>();
  const sent: [string, unknown][] = [];
  const p: AutomergePresence = {
    broadcast: (channel, value) => void sent.push([channel, value]),
    getLocalState: () => ({}),
    getPeerStates: () => ({ value: Object.fromEntries(Object.entries(peers).map(([id, value]) => [id, { value }])) }),
    on: (_: string, listener: (e: AutomergePresenceEvent) => void) => listeners.add(listener),
    off: (_: string, listener: (e: AutomergePresenceEvent) => void) => listeners.delete(listener),
  };
  return {
    presence: p,
    sent,
    emit: () => {
      for (const listener of listeners) listener({});
    },
  };
}

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("remote cursors are drawn and the selection is sent", async () => {
  // another person's Automerge cursors are drawn where they point, and this editor's selection goes out as cursors
  const { schema } = basicSchemaAdapter;
  const seed = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Hello world")])]);
  const doc = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, path, pmNodeToSpans(basicSchemaAdapter, seed)));
  const handle = { doc: () => doc };
  // "world" is text indexes 6 to 11: the first paragraph has no block marker.
  const ada = { user: { name: "Ada", color: "#2383e2" }, cursor: { anchor: A.getCursor(doc, path, 6), head: A.getCursor(doc, path, 11) } };
  const { presence: p, sent, emit } = presence({ "peer-ada": ada });

  const { nodes, marks } = schema.spec;
  const extension = union(
    nodeSpecs.of(nodes.toObject()),
    markSpecs.of(marks.toObject()),
    automergeSync.cursors({ handle, path, adapter: basicSchemaAdapter, presence: p, user: { name: "Me", color: "#000000" } }),
  );
  current = setup(extension, ({ doc, p }) => doc(p("Hello world")));
  const { view } = current;
  emit();
  await Promise.resolve();

  const [who] = collaborationCursors.collaboratorsOf(view.state) ?? [];
  expect(who).toMatchObject({ id: "peer-ada", name: "Ada", color: "#2383e2" });
  expect(view.state.doc.textBetween(who!.anchor!, who!.head!)).toBe("world");
  expect(view.dom.querySelector("[data-slot=collaborator-label]")?.textContent).toBe("Ada");
  expect(sent[0]).toEqual(["user", { name: "Me", color: "#000000" }]);

  // Selecting "Hello" here, with focus, sends it as cursors that read back as text indexes 0 to 5.
  view.focus();
  current.select(1, 6);
  const [channel, cursor] = sent.at(-1) as [string, { anchor: A.Cursor; head: A.Cursor }];
  expect(channel).toBe("cursor");
  expect([A.getCursorPosition(doc, path, cursor.anchor), A.getCursorPosition(doc, path, cursor.head)]).toEqual([0, 5]);
});

test("a peer without user or cursor is named by its id", async () => {
  // a peer with no user or cursor is named by its id, with no position; blur withdraws this editor's cursor
  const { schema } = basicSchemaAdapter;
  const seed = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("Hi")])]);
  const doc = A.change(A.from<Text>({ text: "" }), (d) => A.updateSpans(d, path, pmNodeToSpans(basicSchemaAdapter, seed)));
  const { presence: p, sent, emit } = presence({ "peer-bob-1234": {} });
  const { nodes, marks } = schema.spec;
  current = setup(
    union(
      nodeSpecs.of(nodes.toObject()),
      markSpecs.of(marks.toObject()),
      automergeSync.cursors({ handle: { doc: () => doc }, path, adapter: basicSchemaAdapter, presence: p }),
    ),
    ({ doc, p }) => doc(p("Hi")),
  );
  const { view } = current;
  emit();
  await Promise.resolve();
  expect(collaborationCursors.collaboratorsOf(view.state)).toEqual([{ id: "peer-bob-1234", name: "User peer-b", color: "#ffa500" }]);

  view.focus();
  current.select(2);
  expect(sent.at(-1)?.[0]).toBe("cursor");
  view.dom.blur();
  view.dom.dispatchEvent(new FocusEvent("focusout"));
  expect(sent.at(-1)).toEqual(["cursor", null]);
});
