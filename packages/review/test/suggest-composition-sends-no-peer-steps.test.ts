import { defineBasicExtension } from "@editor-components/basic";
import { addEffects, createState, defineMode, definePlugin, remoteEffect, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab";
import type { EditorState } from "prosemirror-state";
import { Step } from "prosemirror-transform";
import { afterEach, expect, test } from "vitest";
import { defineSuggestions } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// Recording a composition takes back every step since it began, a peer's too, and puts the peer's
// in again. Those are this peer's steps now: prosemirror-collab (or any binding that sends steps)
// sends the peer's edit back as this peer deleting it and typing it again. When the peer has since
// deleted that text, the copy sent back brings it back.
test("recording a composition sends no step for a peer's edit made during it", async () => {
  const content = "<p>hello</p><p>world</p>";
  current = setup(
    union(
      defineBasicExtension(),
      defineSuggestions({ generateId: () => "s" }),
      defineMode({ mode: "suggest" }),
      definePlugin(() => collab({ clientID: "a" })),
    ),
    content,
  );
  const { view } = current;
  // The other peer and the authority's log.
  let b: EditorState = createState(
    union(
      defineBasicExtension(),
      defineSuggestions(),
      definePlugin(() => collab({ clientID: "b" })),
    ),
    { content },
  );
  const log: { step: Step; client: string | number }[] = [];
  const send = (state: EditorState) => {
    const sendable = sendableSteps(state);
    if (sendable && getVersion(state) === log.length) for (const step of sendable.steps) log.push({ step, client: sendable.clientID });
  };
  const receive = (state: EditorState) => {
    const missed = log.slice(getVersion(state));
    return addEffects(
      receiveTransaction(
        state,
        missed.map((m) => Step.fromJSON(state.schema, m.step.toJSON())),
        missed.map((m) => m.client),
      ),
      remoteEffect.of(true),
    );
  };

  view.dispatch(view.state.tr.insertText("你", 6).setMeta("composition", 1));
  // b types "!" while a's IME is open, and a hears of it.
  b = b.apply(b.tr.insertText("!", b.doc.content.size - 1));
  send(b);
  b = b.apply(receive(b));
  view.dispatch(receive(view.state));
  // The composition ends, and is recorded.
  await Promise.resolve();
  // b takes its "!" out again before a sends anything.
  b = b.apply(b.tr.delete(b.doc.content.size - 2, b.doc.content.size - 1));
  send(b);
  b = b.apply(receive(b));
  // a catches up and sends.
  view.dispatch(receive(view.state));
  send(view.state);
  view.dispatch(receive(view.state));
  b = b.apply(receive(b));
  // Actual: "world!" on both: a's recording sent b's "!" back as a's own.
  expect(b.doc.lastChild!.textContent).toBe("world");
  expect(view.state.doc.lastChild!.textContent).toBe("world");
});
