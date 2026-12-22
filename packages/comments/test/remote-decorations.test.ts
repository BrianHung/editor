import { basicSetup } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { collabPeers } from "@editor-components/test-utils";
import type { EditorState } from "prosemirror-state";
import type { DecorationSet } from "prosemirror-view";
import { expect, test } from "vitest";
import { commentsOf, comments } from "../src";

const drawn = (state: EditorState) => {
  const set = state.plugins
    .map((p) => p.props.decorations?.call(p, state))
    .find((d) => d && (d as DecorationSet).find().some((x) => "data-comment-ids" in ((x as unknown as { type: { attrs?: object } }).type.attrs ?? {}))) as
    | DecorationSet
    | undefined;
  return (set?.find() ?? []).map((d) => `${d.from}-${d.to}`);
};
const live = (state: EditorState) =>
  commentsOf(state)
    .comments.filter((c) => !c.orphaned)
    .map((c) => `${c.from}-${c.to}`);

test("a remote whole-document change redraws the highlight", () => {
  // after another peer's whole-document change, the highlight is drawn where the anchor was found
  const ext = union(basicSetup(), comments());
  const {
    peers: [a, b],
    sync,
  } = collabPeers(({ doc, p }) => doc(p("ab ab")), { a: ext, b: ext }, { wholeDocument: true });
  // A comment on the first "ab".
  a!.edit((s) => addEffectsOf(s));
  function addEffectsOf(s: EditorState) {
    let out = s.tr;
    comments.add("c", { from: 1, to: 3 })(s, (tr) => (out = tr));
    return out;
  }
  expect(live(a!.state)).toEqual(["1-3"]);
  // Bob deletes the first "ab ": the commented text is gone.
  b!.edit((s) => s.tr.delete(1, 4));
  sync();
  expect(a!.state.doc.textContent).toBe("ab");
  // The anchor, found through the steps, is orphaned...
  expect(live(a!.state)).toEqual([]);
  // ...but the decoration, mapped through the diff, still highlights the remaining "ab".
  expect(drawn(a!.state)).toEqual(live(a!.state));
});
