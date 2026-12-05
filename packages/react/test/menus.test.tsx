import { Priority, sequence, toggleMark, union, withPriority } from "@editor-components/core";
import { defineBasicExtension, toggleBlockquote, toggleHeading } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { type Command, TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { Fragment } from "react";
import { afterEach, expect, test } from "vitest";
import { Editor, SuggestionMenu, Toolbar, useBubbleMenu, useEditorView } from "../src";

afterEach(cleanup);

const extension = union(withPriority(defineTrigger({ chars: { "/": "slash", "@": "mention" }, spaced: ["mention"] }), Priority.high), defineBasicExtension());
const blocks: { label: string; group: string; command: Command }[] = [
  { label: "Heading 1", group: "Headings", command: toggleHeading({ level: 1 }) },
  { label: "Heading 2", group: "Headings", command: toggleHeading({ level: 2 }) },
  { label: "Quote", group: "Blocks", command: toggleBlockquote() },
];

let view: EditorView;
function Probe() {
  const mounted = useEditorView();
  if (mounted) view = mounted;
  return null;
}

/** A bubble menu with no popover: shown while open, its anchor the selection. */
function Bubble() {
  const { open, anchor, menuProps } = useBubbleMenu({ shouldShow: (s) => !s.selection.empty });
  return open ? (
    <div {...menuProps} data-anchored={anchor() ? "" : undefined}>
      bubble <button type="button">Bubble bold</button>
    </div>
  ) : null;
}

function App({ content = "<p></p>" }: { content?: string }) {
  return (
    <Editor.Root extension={extension} defaultContent={content}>
      <Probe />
      <Editor.Content />
      <SuggestionMenu.Root kind="slash" items={blocks} onSelect={(item, view) => item.command(view.state, view.dispatch, view)}>
        <SuggestionMenu.List aria-label="Blocks">
          {(items: typeof blocks) => (
            <>
              {["Headings", "Blocks"].map((group, i) => {
                const inGroup = items.filter((item) => item.group === group);
                return inGroup.length ? (
                  <Fragment key={group}>
                    {i > 0 && <SuggestionMenu.Separator />}
                    <SuggestionMenu.Group id={group}>
                      <SuggestionMenu.GroupLabel>{group}</SuggestionMenu.GroupLabel>
                      {inGroup.map((item) => (
                        <SuggestionMenu.Item key={item.label} item={item}>
                          {item.label}
                        </SuggestionMenu.Item>
                      ))}
                    </SuggestionMenu.Group>
                  </Fragment>
                ) : null;
              })}
              <SuggestionMenu.Empty>No results</SuggestionMenu.Empty>
            </>
          )}
        </SuggestionMenu.List>
      </SuggestionMenu.Root>
      <Toolbar.Root aria-label="Formatting">
        <Toolbar.Group aria-label="Text">
          <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
          <Toolbar.Block node="heading" attrs={{ level: 1 }}>
            H1
          </Toolbar.Block>
        </Toolbar.Group>
        <Toolbar.Separator />
        <Toolbar.Button command={sequence(toggleHeading({ level: 2 }), toggleMark("em"))}>H2 italic</Toolbar.Button>
        <input aria-label="URL" />
      </Toolbar.Root>
      <Bubble />
    </Editor.Root>
  );
}

const type = (text: string) =>
  act(async () => {
    for (const ch of text) {
      const { from, to } = view.state.selection;
      if (!view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to))))
        view.dispatch(view.state.tr.insertText(ch, from, to));
    }
  });
const press = (key: string) =>
  act(async () => {
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key })));
  });

const highlighted = () => document.querySelector<HTMLElement>("[role=option][data-highlighted]");

test("`/` opens a listbox the text points into; typing narrows it; the arrows and Enter pick", async () => {
  render(<App />);
  await act(async () => {});
  expect(screen.queryByRole("listbox")).toBe(null);
  await type("/");
  const list = screen.getByRole("listbox", { name: "Blocks" });
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Heading 1", "Heading 2", "Quote"]);
  expect(screen.getByRole("group", { name: "Headings" })).toBeTruthy();
  expect(within(list).getAllByRole("separator")).toHaveLength(1);
  const dom = view.dom;
  expect(dom.getAttribute("role")).toBe("textbox");
  expect([dom.getAttribute("aria-expanded"), dom.getAttribute("aria-haspopup"), dom.getAttribute("aria-autocomplete")]).toEqual(["true", "listbox", "list"]);
  expect(dom.getAttribute("aria-controls")).toBe(list.id);
  expect(highlighted()?.textContent).toBe("Heading 1");
  expect(dom.getAttribute("aria-activedescendant")).toBe(highlighted()?.id);
  await type("head");
  expect(screen.getAllByRole("option")).toHaveLength(2);
  await press("ArrowDown");
  expect(highlighted()?.textContent).toBe("Heading 2");
  expect(dom.getAttribute("aria-activedescendant")).toBe(highlighted()?.id);
  await press("ArrowDown");
  expect(highlighted()?.textContent).toBe("Heading 1");
  await press("End");
  await press("Enter");
  expect(screen.queryByRole("listbox")).toBe(null);
  expect(view.state.doc.toString()).toBe("doc(heading)");
  expect(view.state.doc.firstChild!.attrs.level).toBe(2);
  for (const name of ["aria-controls", "aria-expanded", "aria-activedescendant"]) expect(dom.hasAttribute(name)).toBe(false);
});

test("a click picks; nothing matching shows Empty, and Escape closes", async () => {
  render(<App />);
  await act(async () => {});
  await type("/quo");
  await act(async () => {
    fireEvent.click(screen.getByRole("option", { name: "Quote" }));
  });
  expect(view.state.doc.toString()).toBe("doc(blockquote(paragraph))");
  await type("/zzz");
  expect(screen.getByText("No results")).toBeTruthy();
  expect(view.dom.hasAttribute("aria-activedescendant")).toBe(false);
  await press("Escape");
  expect(screen.queryByRole("listbox")).toBe(null);
  expect(view.state.doc.textContent).toBe("/zzz");
});

test("toolbar buttons show what's on and run commands; the arrows move between them", async () => {
  render(<App content="<p>hello</p>" />);
  await act(async () => {});
  const bold = screen.getByRole("button", { name: "Bold" });
  const h1 = screen.getByRole("button", { name: "H1" });
  expect(screen.getByRole("toolbar").getAttribute("aria-orientation")).toBe("horizontal");
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  expect(bold.getAttribute("aria-pressed")).toBe("false");
  await act(async () => {
    fireEvent.click(bold);
  });
  expect(bold.getAttribute("aria-pressed")).toBe("true");
  expect(bold.hasAttribute("data-active")).toBe(true);
  await act(async () => {
    fireEvent.click(h1);
  });
  expect(view.state.doc.toString()).toBe('doc(heading(strong("hello")))');
  expect(h1.getAttribute("aria-pressed")).toBe("true");
  expect(screen.getByRole("group", { name: "Text" })).toBeTruthy();
  // The arrows move between buttons, across groups; a field keeps its own.
  bold.focus();
  fireEvent.keyDown(bold, { key: "ArrowRight" });
  expect(document.activeElement).toBe(h1);
  const both = screen.getByRole("button", { name: "H2 italic" });
  fireEvent.keyDown(h1, { key: "ArrowRight" });
  expect(document.activeElement).toBe(both);
  fireEvent.keyDown(both, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(h1);
  const url = screen.getByRole("textbox", { name: "URL" });
  url.focus();
  fireEvent.keyDown(url, { key: "ArrowLeft" });
  expect(document.activeElement).toBe(url);
});

test("a button of several commands is enabled when they apply in turn, and runs as one step", async () => {
  render(<App content="<p>hello</p>" />);
  await act(async () => {});
  const both = screen.getByRole("button", { name: "H2 italic" });
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  expect(both.hasAttribute("aria-disabled")).toBe(false);
  await act(async () => {
    fireEvent.click(both);
  });
  expect(view.state.doc.toString()).toBe('doc(heading(em("hello")))');
});

test("the bubble menu shows over a selection while the editor has focus; Alt+F10 goes in and Escape out", async () => {
  render(<App content="<p>hello</p>" />);
  await act(async () => {});
  expect(document.querySelector("[data-slot=bubble-menu]")).toBe(null);
  await act(async () => {
    view.dom.focus();
    fireEvent.focus(view.dom);
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 1, 6)));
  });
  expect(document.querySelector("[data-slot=bubble-menu]")!.hasAttribute("data-anchored")).toBe(true);
  // Alt+F10 moves into it from the text; Escape goes back.
  await act(async () => {
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key: "F10", altKey: true })));
  });
  const inside = screen.getByRole("button", { name: "Bubble bold" });
  expect(document.activeElement).toBe(inside);
  await act(async () => {
    fireEvent.keyDown(inside, { key: "Escape" });
  });
  expect(document.activeElement).toBe(view.dom);
  expect(view.state.selection.from).toBe(1);
  await act(async () => {
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  });
  expect(document.querySelector("[data-slot=bubble-menu]")).toBe(null);
});

let undoable = false;
function Flippable() {
  return (
    <Editor.Root extension={extension} defaultContent="<p>hi</p>">
      <Probe />
      <Editor.Content />
      <Toolbar.Root aria-label="Edit">
        <Toolbar.Button command={() => undoable}>Undo</Toolbar.Button>
        <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
        <Toolbar.Button
          command={() => {
            throw new Error("asked");
          }}
        >
          Broken
        </Toolbar.Button>
      </Toolbar.Root>
    </Editor.Root>
  );
}

test("a button whose command doesn't apply is aria-disabled, still reachable, and does nothing", async () => {
  undoable = false;
  render(<Flippable />);
  await act(async () => {});
  const undo = screen.getByRole("button", { name: "Undo" });
  expect(screen.getByRole("button", { name: "Broken" }).getAttribute("aria-disabled")).toBe("true");
  expect(undo.getAttribute("aria-disabled")).toBe("true");
  undo.focus();
  fireEvent.keyDown(undo, { key: "ArrowRight" });
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Bold" }));
  undoable = true;
  await act(async () => {
    view.dispatch(view.state.tr.insertText("!", 3));
  });
  expect(undo.hasAttribute("aria-disabled")).toBe(false);
});

test("toolbar buttons are aria-disabled while the editor can't be edited", async () => {
  render(
    <Editor.Root extension={extension} defaultContent="<p>hello</p>" editable={false}>
      <Toolbar.Root aria-label="Formatting">
        <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
      </Toolbar.Root>
      <Editor.Content />
    </Editor.Root>,
  );
  await act(async () => {});
  expect(screen.getByRole("button", { name: "Bold" }).getAttribute("aria-disabled")).toBe("true");
});
