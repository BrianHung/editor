import { Priority, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { Editor, SuggestionMenu, useEditorView } from "@editor-components/react";
import data from "@emoji-components/data/en/iamcal.json";
import { act, cleanup, render } from "@testing-library/react";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test } from "vitest";
import { defineEmoji, type EmojiMatch } from "../src";
import { EmojiPicker, EmojiProvider, useEmojiMenu } from "../src/react";

afterEach(cleanup);
// jsdom has no canvas; emoji-components checks the font's emoji with one, and draws text without it.
HTMLCanvasElement.prototype.getContext = () => null;

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

function Menu() {
  const menu = useEmojiMenu({ limit: 3 });
  return (
    <SuggestionMenu.Provider value={menu}>
      {menu.open ? (
        <SuggestionMenu.List aria-label="Emoji">
          {(items: EmojiMatch[]) =>
            items.map((m) => (
              <SuggestionMenu.Item key={m.unified} item={m}>
                {m.emoji}
              </SuggestionMenu.Item>
            ))
          }
        </SuggestionMenu.List>
      ) : null}
    </SuggestionMenu.Provider>
  );
}

const extension = union(defineBasicExtension(), withPriority(defineTrigger({ chars: { ":": "emoji" } }), Priority.high), defineEmoji());

function type(text: string) {
  for (const ch of text) {
    const { from, to } = view.state.selection;
    if (!view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to))))
      view.dispatch(view.state.tr.insertText(ch, from, to));
  }
}
const press = (key: string) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

test("the : menu offers emoji for the query, and Enter inserts the highlighted one", async () => {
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
  expect(document.querySelector("[aria-label=Emoji]")?.textContent ?? "").toBe("");
  await act(async () => type("mile"));
  expect([...document.querySelectorAll("[aria-label=Emoji] [role=option]")].map((li) => li.textContent)).toEqual(["😄", "😃", "😸"]);
  await act(async () => void press("ArrowDown"));
  await act(async () => void press("Enter"));
  expect(view.state.doc.textContent).toBe("hi 😃");
  // The menu gave the editor its store, so the rule converts too.
  await act(async () => type(" :tada:"));
  expect(view.state.doc.textContent).toBe("hi 😃 🎉");
});

test("an emoticon closes the : menu, so Enter isn't kept from the editor", async () => {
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
