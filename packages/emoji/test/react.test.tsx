import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { Editor, useEditorView } from "@editor-components/react";
import data from "@emoji-components/data/en/iamcal.json";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineEmoji, type EmojiCompletion } from "../src";
import { EmojiPicker, EmojiProvider, useEmojiCompletions } from "../src/react";

afterEach(cleanup);
// jsdom has no canvas; emoji-components checks the font's emoji with one, and draws text without it.
HTMLCanvasElement.prototype.getContext = () => null;
Element.prototype.scrollIntoView = () => {};

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

function Menu() {
  useEmojiCompletions({ limit: 3 });
  const list = useAutocomplete<EmojiCompletion>();
  return list.open ? (
    <Autocomplete.Provider value={list}>
      <Autocomplete.List aria-label="Emoji">
        {list.options.map((option, index) => (
          <Autocomplete.Item key={option.completion.label} index={index}>
            {option.completion.emoji?.emoji}
          </Autocomplete.Item>
        ))}
      </Autocomplete.List>
    </Autocomplete.Provider>
  ) : null;
}

const extension = union(defineBasicExtension(), defineEmoji());

function type(text: string) {
  for (const ch of text) {
    const { from, to } = view.state.selection;
    if (!view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to))))
      view.dispatch(view.state.tr.insertText(ch, from, to));
  }
}
const press = (key: string) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

test("the : completions offer emoji for the query, and Enter inserts the highlighted one", async () => {
  render(
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <Editor.Root extension={extension}>
        <Probe />
        <Editor.Content />
        <Menu />
      </Editor.Root>
    </EmojiProvider>,
  );
  await act(async () => {});
  await act(async () => type("hi :s"));
  expect(document.querySelector("[aria-label=Emoji]")).toBe(null);
  await act(async () => type("mile"));
  expect([...document.querySelectorAll("[aria-label=Emoji] [role=option]")].map((li) => li.textContent)).toEqual(["😄", "😃", "😸"]);
  await act(async () => void press("ArrowDown"));
  await act(async () => void press("Enter"));
  expect(view.state.doc.textContent).toBe("hi 😃");
  // The menu gave the editor its store, so the rule converts too.
  await act(async () => type(" :tada:"));
  expect(view.state.doc.textContent).toBe("hi 😃 🎉");
});

test("an emoticon offers no completions, so Enter reaches the editor", async () => {
  render(
    <EmojiProvider renderer="native" data={data}>
      <Editor.Root extension={extension}>
        <Probe />
        <Editor.Content />
        <Menu />
      </Editor.Root>
    </EmojiProvider>,
  );
  await act(async () => {});
  await act(async () => type("ok :)"));
  await act(async () => void press("Enter"));
  expect(view.state.doc.childCount).toBe(2);
});

test("arrow keys move through the picker's grid, and picking inserts into the editor", async () => {
  render(
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <Editor.Root extension={extension}>
        <Probe />
        <Editor.Content />
        <EmojiPicker.Root columns={8} recents={false}>
          <EmojiPicker.Search>
            <EmojiPicker.SearchInput />
          </EmojiPicker.Search>
          <EmojiPicker.Viewport style={{ height: 300 }} />
        </EmojiPicker.Root>
      </Editor.Root>
    </EmojiProvider>,
  );
  await act(async () => {});
  const input = document.querySelector("input")!;
  const highlighted = () => document.getElementById(input.getAttribute("aria-activedescendant") ?? "")?.getAttribute("data-unified");
  const key = (k: string) => act(async () => void input.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })));
  await act(async () => input.focus());
  await key("ArrowDown");
  expect(highlighted()).toBe("1f600");
  await key("ArrowRight");
  expect(highlighted()).toBe("1f603");
  // Down is a row of 8 further on.
  await key("ArrowDown");
  expect(document.getElementById(input.getAttribute("aria-activedescendant")!)?.getAttribute("data-index")).toBe("9");
  await key("ArrowUp");
  expect(highlighted()).toBe("1f603");
  await key("Enter");
  expect(view.state.doc.textContent).toBe("😃");
});
