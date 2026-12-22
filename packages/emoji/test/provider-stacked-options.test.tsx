import { autocompleteOf } from "@editor-components/autocomplete";
import { createState, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor } from "@editor-components/react";
import data from "@emoji-components/data/en/iamcal.json";
import { act, cleanup, render } from "@testing-library/react";
import { EmojiProvider } from "emoji-components";
import { EditorView } from "prosemirror-view";
import { useLayoutEffect, useRef, useState } from "react";
import { afterEach, expect, test } from "vitest";
import { emoji, emojiCompletions } from "../src";
import { useEmojiCompletions } from "../src/react";
import { useEditorEmojiStore } from "../src/react/use-editor-emoji-store";

afterEach(cleanup);
HTMLCanvasElement.prototype.getContext = () => null;

let view: EditorView;

/** A part that keeps the emoji data in the editor, as a picker would, whichever list parts come and go. */
function Data() {
  useEditorEmojiStore();
  return null;
}

function Completions({ limit }: { limit: number }) {
  useEmojiCompletions({ limit });
  return null;
}

/** A view the app owns, with two parts that each configure the `:` list, either shown or not. */
function Owned({ a, b }: { a: boolean; b: boolean }) {
  const [initial] = useState(() => createState(union(basicSetup(), emoji(), emojiCompletions())));
  const [state, setState] = useState(initial);
  const [owned, setOwned] = useState<EditorView | null>(null);
  const mount = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const made: EditorView = new EditorView(mount.current, {
      state: initial,
      dispatchTransaction: (tr) => {
        made.updateState(made.state.apply(tr));
        setState(made.state);
      },
    });
    view = made;
    setOwned(made);
    return () => made.destroy();
  }, [initial]);
  return (
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <div ref={mount} />
      <Editor.Provider view={owned} state={state}>
        <Data />
        {a && <Completions limit={2} />}
        {b && <Completions limit={5} />}
      </Editor.Provider>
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
  // under Editor.Provider, a part that unmounts before one mounted after it leaves its options behind once both are gone
  const { rerender } = render(<Owned a b />);
  await act(async () => {});
  // The first part goes, then the second: nothing configures the list any more, so it offers the default 8.
  rerender(<Owned a={false} b />);
  await act(async () => {});
  rerender(<Owned a={false} b={false} />);
  await act(async () => {});
  await act(async () => type("hi :smi"));
  await act(async () => {});
  expect(autocompleteOf(view.state)?.options.length).toBe(8);
});
