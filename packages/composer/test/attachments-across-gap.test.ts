import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { EditorView } from "prosemirror-view";
import { afterEach, beforeAll, expect, test } from "vitest";
import { addAttachments, attachmentsOf, defineComposer } from "../src";

beforeAll(() => {
  URL.createObjectURL = () => "blob:x";
  URL.revokeObjectURL = () => {};
});

let view: EditorView | undefined;
afterEach(() => view?.destroy());

const flush = () => new Promise((resolve) => setTimeout(resolve));

test("a file attached in a state the view was given whole (a gap to its listeners) still goes in, not 'failed'", async () => {
  const place = document.createElement("div");
  document.body.append(place);
  // A view whose state the app keeps, updated with `updateState` and not recorded: its listeners hear a gap.
  const made: EditorView = new EditorView(place, {
    state: createState(union(defineComposer({ attachments: true }), defineBasicExtension())),
    dispatchTransaction: (tr) => made.updateState(made.state.apply(tr)),
  });
  view = made;
  addAttachments([new File(["hi"], "a.txt", { type: "text/plain" })])(made.state, made.dispatch);
  await flush();
  expect(attachmentsOf(made.state).map((a) => a.status)).toEqual(["done"]);
});
