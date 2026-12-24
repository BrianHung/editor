import { autocompletionOf } from "@editor-components/autocomplete";
import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import data from "@emoji-components/data/en/iamcal.json";
import { act, cleanup, render } from "@testing-library/react";
import { EmojiProvider } from "emoji-components";
import type { EditorView } from "prosemirror-view";
import { useState } from "react";
import { ProseMirror } from "@handlewithcare/react-prosemirror";
import { useOwnedState } from "@editor-components/test-utils/react";
import { afterEach, expect, test } from "vitest";
import { emoji, emojiCompletions } from "../src";
import { useEmojiCompletions } from "../src/react";
import { useEditorEmojiStore } from "../src/react/picker";

afterEach(cleanup);
HTMLCanvasElement.prototype.getContext = () => null;

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** A part that keeps the emoji data in the editor, as a picker would, whichever list parts come and go. */
function Data() {
  useEditorEmojiStore();
  return null;
}

function Completions({ limit }: { limit: number }) {
  useEmojiCompletions({ limit });
  return null;
}

/** An editor whose state the app keeps, with two parts that each configure the `:` list, either shown or not. */
function Owned({ a, b }: { a: boolean; b: boolean }) {
  const [initial] = useState(() => createState(union(basicSetup(), emoji(), emojiCompletions())));
  const { state, dispatchTransaction } = useOwnedState(initial);
  return (
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <ProseMirror state={state} dispatchTransaction={dispatchTransaction}>
        <Probe />
        <Editor.Content />
        <Data />
        {a && <Completions limit={2} />}
        {b && <Completions limit={5} />}
      </ProseMirror>
    </EmojiProvider>
  );
}

function type(text: string) {
  for (const ch of text) {
    const { from, to } = view.state.selection;
    if (!view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to))))
      view.dispatch(view.state.tr.insertText(ch, from, to));
  }
}

test("a part unmounted first leaves its options until both go", async () => {
  // under an app's own ProseMirror, a part that unmounts before one mounted after it leaves its options behind once both are gone
  const { rerender } = render(<Owned a b />);
  await act(async () => {});
  // The first part goes, then the second: nothing configures the list any more, so it offers the default 8.
  rerender(<Owned a={false} b />);
  await act(async () => {});
  rerender(<Owned a={false} b={false} />);
  await act(async () => {});
  await act(async () => type("hi :smi"));
  await act(async () => {});
  expect(autocompletionOf(view.state)?.options.length).toBe(8);
});
