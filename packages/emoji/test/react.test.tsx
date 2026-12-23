import { autocompletionOf, type CompletionSource, completionSource, autocompletion } from "@editor-components/autocomplete";
import { Autocomplete, useAutocomplete } from "@editor-components/autocomplete/react";
import { createState, type Extension, union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { Editor, useEditorView } from "@editor-components/react";
import data from "@emoji-components/data/en/iamcal.json";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { EditorView } from "prosemirror-view";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { afterEach, expect, test } from "vitest";
import { emoji, emojiCompletions, type EmojiCompletion } from "../src";
import { EmojiPicker as Parts, EmojiProvider, type UseEmojiSuggestionsReturnValue } from "emoji-components";
import { EmojiPicker, useEmojiCompletions, useEmojiMenu } from "../src/react";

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
    <Autocomplete.Root value={list}>
      <Autocomplete.List aria-label="Emoji">
        {list.options.map((option, index) => (
          <Autocomplete.Item key={option.completion.label} index={index}>
            {option.completion.emoji?.emoji}
          </Autocomplete.Item>
        ))}
      </Autocomplete.List>
    </Autocomplete.Root>
  ) : null;
}

const extension = union(basicSetup(), emoji());

function type(text: string) {
  for (const ch of text) {
    const { from, to } = view.state.selection;
    if (!view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to))))
      view.dispatch(view.state.tr.insertText(ch, from, to));
  }
}
const press = (key: string) => view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));

test(": completions insert the highlighted emoji on Enter", async () => {
  // the : completions offer emoji for the query, and Enter inserts the highlighted one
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
  expect([...document.querySelectorAll("[aria-label=Emoji] [role=option]")].map((li) => li.textContent)).toEqual(["😄", "😸", "😃"]);
  await act(async () => void press("ArrowDown"));
  await act(async () => void press("Enter"));
  expect(view.state.doc.textContent).toBe("hi 😸");
  // The completions gave the editor its store, so the rule converts too.
  await act(async () => type(" :tada:"));
  expect(view.state.doc.textContent).toBe("hi 😸 🎉");
});

// Three rows of eight: enough grid to move through. jsdom lays nothing out, so the picker draws every
// emoji it is given, and all 1,900 take seconds under load.
const grid = { ...data, emojis: data.emojis.slice(0, 24) };

test("arrows move through the grid; picking inserts", async () => {
  render(
    <EmojiProvider renderer="native" data={grid} defaultFrequents={{}}>
      <Editor.Root extension={extension}>
        <Probe />
        <Editor.Content />
        <EmojiPicker.Root columns={8} frequent={false}>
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

/** A view the app makes and owns, as a composer does, with the hooks given it through `Editor.Provider`. */
function OwnedView({ children, completions = emojiCompletions({ limit: 3 }), lazy }: { children: ReactNode; completions?: Extension; lazy?: boolean }) {
  const [initial] = useState(() => createState(union(basicSetup(), emoji({ lazy }), completions)));
  const [state, setState] = useState(initial);
  const [owned, setOwned] = useState<EditorView | null>(null);
  const mount = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const made: EditorView = new EditorView(mount.current, {
      state: initial,
      dispatchTransaction: (tr) => {
        const next = made.state.apply(tr);
        made.updateState(next);
        // The view's state, not `next`: a plugin view may have dispatched while it updated.
        setState(made.state);
      },
    });
    view = made;
    setOwned(made);
    return () => made.destroy();
  }, [initial]);
  return (
    <>
      <div ref={mount} />
      <Editor.Provider view={owned} state={state}>
        {children}
      </Editor.Provider>
    </>
  );
}

let menu: UseEmojiSuggestionsReturnValue;
/** emoji-components' suggestion menu, as its styled menus draw one. */
function SuggestionMenu() {
  menu = useEmojiMenu();
  if (!menu.open) return null;
  return (
    <ul {...menu.getListProps()}>
      {menu.suggestions.map((s, index) => (
        <li key={s.record.unified} {...menu.getOptionProps(index)}>
          {s.shortcode.slice(0, s.match?.[1] ?? 0)}|{s.shortcode.slice(s.match?.[1] ?? 0)}
        </li>
      ))}
    </ul>
  );
}

test("useEmojiMenu gives an app-owned view the : list", async () => {
  // useEmojiMenu gives a view the app owns the : list in emoji-components' shape; the editor keeps the keys
  render(
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <OwnedView>
        <SuggestionMenu />
      </OwnedView>
    </EmojiProvider>,
  );
  await act(async () => {});
  await act(async () => type("hi :smi"));
  expect(menu.open).toBe(true);
  expect(menu.query).toBe("smi");
  // Each with its record, and where the query is in its shortcode, for the menu to mark.
  expect(menu.suggestions).toHaveLength(3);
  expect(menu.suggestions[0]).toMatchObject({ record: { unified: "1f603" }, shortcode: "smiley", match: [0, 3] });
  expect(menu.suggestions.every((s) => s.shortcode.startsWith("smi") && s.match?.join() === "0,3")).toBe(true);
  expect(menu.highlightedIndex).toBe(0);
  const options = () => [...document.querySelectorAll("[role=option]")];
  expect(options().map((o) => o.textContent)).toEqual(menu.suggestions.map((s) => `smi|${s.shortcode.slice(3)}`));
  // The text names the list and its highlighted option, as the autocomplete's own parts do.
  expect(view.dom.getAttribute("aria-controls")).toBe(document.querySelector("[role=listbox]")!.id);
  expect(view.dom.getAttribute("aria-activedescendant")).toBe(options()[0]!.id);

  // The keys are the editor's: the menu takes none, and ↓ moves the highlight it shows.
  expect(menu.onKeyDown(new KeyboardEvent("keydown", { key: "ArrowDown" }))).toBe(false);
  await act(async () => void press("ArrowDown"));
  expect(menu.highlightedIndex).toBe(1);
  expect(options()[1]!.getAttribute("aria-selected")).toBe("true");
  await act(async () => menu.highlight(2));
  expect(view.dom.getAttribute("aria-activedescendant")).toBe(options()[2]!.id);

  // A press picks, in place of the query.
  await act(async () => void fireEvent.mouseDown(options()[0]!));
  expect(view.state.doc.textContent).toBe("hi 😃");
  expect(menu.open).toBe(false);

  await act(async () => type(" :tad"));
  await act(async () => menu.dismiss());
  expect(menu.open).toBe(false);
  expect(view.state.doc.textContent).toBe("hi 😃 :tad");
});

test("useEmojiMenu's insert replaces the query", async () => {
  render(
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <OwnedView>
        <SuggestionMenu />
      </OwnedView>
    </EmojiProvider>,
  );
  await act(async () => {});
  await act(async () => type("go :ta"));
  expect(menu.open).toBe(true);
  await act(async () =>
    menu.insert({
      emoji: "🎉",
      unified: "1f389",
      baseUnified: "1f389",
      name: "party popper",
      shortcode: "tada",
      shortcodes: ["tada"],
      skinTone: 0,
      isCustom: false,
    }),
  );
  expect(view.state.doc.textContent).toBe("go 🎉");
});

test("useEmojiMenu follows the : query among other sources", async () => {
  // useEmojiMenu's query and insert are the : query's, though another source's list starts before it
  // An @ source for full names, as a people menu has: single spaces allowed in the query.
  const people: CompletionSource = (ctx) => {
    const t = ctx.trigger("@", { spaced: true });
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Ada Lovelace" }] };
  };
  render(
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <OwnedView completions={union(emojiCompletions({ limit: 3 }), completionSource.of(people))}>
        <SuggestionMenu />
      </OwnedView>
    </EmojiProvider>,
  );
  await act(async () => {});
  await act(async () => type("hi @Ada :ta"));
  expect(menu.open).toBe(true);
  expect(menu.query).toBe("ta");
  await act(async () =>
    menu.insert({
      emoji: "🎉",
      unified: "1f389",
      baseUnified: "1f389",
      name: "party popper",
      shortcode: "tada",
      shortcodes: ["tada"],
      skinTone: 0,
      isCustom: false,
    }),
  );
  expect(view.state.doc.textContent).toBe("hi @Ada 🎉");
});

/** The / menu, drawn only while it has the list, as an app's block menu is. */
function SlashMenu() {
  const list = useAutocomplete<EmojiCompletion>();
  if (!list.open || list.options.some((o) => o.completion.emoji)) return null;
  return (
    <Autocomplete.Root value={list}>
      <Autocomplete.List aria-label="Blocks">
        {list.options.map((o, i) => (
          <Autocomplete.Item key={o.completion.label} index={i}>
            {o.completion.label}
          </Autocomplete.Item>
        ))}
      </Autocomplete.List>
    </Autocomplete.Root>
  );
}
function Grid() {
  useEmojiMenu({ ownKeys: true });
  return null;
}
test("a mounted grid keeps its keys after another list", async () => {
  const slash: CompletionSource = (ctx) => {
    const t = ctx.trigger("/");
    return t && { from: t.from, queryFrom: t.queryFrom, options: [{ label: "Heading 1" }, { label: "Quote" }], validFor: /^\w*$/ };
  };
  render(
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <Editor.Root extension={union(extension, autocompletion({ sources: [slash] }), emojiCompletions())}>
        <Probe />
        <Editor.Content />
        <SlashMenu />
        <Grid />
      </Editor.Root>
    </EmojiProvider>,
  );
  const settle = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve))));
  await settle();
  await act(async () => type(" /"));
  await settle();
  expect(document.querySelector("[aria-label=Blocks]")).not.toBeNull();
  await act(async () => void press("Escape"));
  await settle();
  await act(async () => type(" :smi"));
  await settle();
  // The grid's keys: ↓ leaves the autocomplete's highlight, for the grid to move its own.
  await act(async () => void press("ArrowDown"));
  expect(autocompletionOf(view.state)?.highlighted).toBe(0);
});

/** A Notion-style `:` menu: emoji-components' grid, searching names and keywords, moving its own highlight with the editor's keys. */
function GridMenu() {
  const view = useEditorView();
  menu = useEmojiMenu({ ownKeys: true });
  if (!view || !menu.open) return null;
  return (
    <Parts.Root query={menu.query} keyboardTarget={view.dom} columns={8} frequent={false} onSelect={(selection) => menu.insert(selection)}>
      <Parts.Viewport style={{ height: 300 }} />
    </Parts.Root>
  );
}

test("a grid with its own keys moves, inserts and closes", async () => {
  // a grid that takes its own keys: the arrows move its highlight, Enter inserts its emoji for the query, and Escape still closes
  render(
    <EmojiProvider renderer="native" data={grid} defaultFrequents={{}}>
      <OwnedView completions={emojiCompletions({ matchBy: "search", limit: 200 })}>
        <GridMenu />
      </OwnedView>
    </EmojiProvider>,
  );
  await act(async () => {});
  await act(async () => type("hi :grin"));
  expect(menu.open).toBe(true);
  const key = (k: string) => act(async () => void view.dom.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })));
  const highlighted = () => document.getElementById(view.dom.getAttribute("aria-activedescendant") ?? "")?.getAttribute("data-unified");
  // Nothing in the grid is highlighted yet, so Enter picks nothing: not the autocomplete's first option, and no new line.
  await key("Enter");
  expect(view.state.doc.textContent).toBe("hi :grin");
  // The text names the grid, which keeps its own active option.
  expect(view.dom.getAttribute("aria-controls")).toBe(document.querySelector("[role=listbox]")?.id);
  // Found by name and keyword, 😁 "grin" first, then 😀 "grinning face".
  await key("ArrowDown");
  expect(highlighted()).toBe("1f601");
  await key("ArrowRight");
  expect(highlighted()).toBe("1f600");
  // The autocomplete's own highlight never moved; Enter picks the grid's cell, in place of the query.
  expect(menu.highlightedIndex).toBe(0);
  await key("Enter");
  expect(view.state.doc.textContent).toBe("hi 😀");
  expect(menu.open).toBe(false);

  await act(async () => type(" :grin"));
  expect(menu.open).toBe(true);
  await key("Escape");
  expect(menu.open).toBe(false);
  expect(view.state.doc.textContent.endsWith(" :grin")).toBe(true);
});

/** What a box that draws its `:` menu only while the list is open mounts all the time: the completions, offered as its look says. */
function Completions({ limit, matchBy }: { limit?: number; matchBy?: "shortcode" | "search" }) {
  useEmojiCompletions({ limit, matchBy });
  return null;
}

test("useEmojiCompletions readies a lazy list as it mounts", async () => {
  // useEmojiCompletions readies a lazy editor's : list under Editor.Provider as it mounts, and its options follow its props
  const box = (limit: number) => (
    <EmojiProvider renderer="native" data={data} defaultFrequents={{}}>
      <OwnedView lazy completions={emojiCompletions()}>
        <Completions limit={limit} />
      </OwnedView>
    </EmojiProvider>
  );
  const { rerender } = render(box(2));
  await act(async () => {});
  // No menu is mounted, and no effect of the app's: the first `:xx` opens the list, the state's own source's.
  await act(async () => type("hi :smi"));
  await act(async () => {});
  expect(autocompletionOf(view.state)?.options.map((o) => o.completion.label)).toHaveLength(2);
  await act(async () => void press("Escape"));
  rerender(box(4));
  await act(async () => {});
  await act(async () => type(" :smi"));
  await act(async () => {});
  expect(autocompletionOf(view.state)?.options).toHaveLength(4);
  // The hook added no source of its own beside the one the view's owner put in.
  expect(new Set(autocompletionOf(view.state)?.options.map((o) => o.completion.label)).size).toBe(4);
});
