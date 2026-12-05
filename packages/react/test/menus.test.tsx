import { Priority, type Editor as EditorInstance, union, withPriority } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineTrigger } from "@editor-components/extensions/trigger";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { BubbleMenu, Editor, SuggestionMenu, Toolbar, useEditor } from "../src";

afterEach(cleanup);

const extension = union(withPriority(defineTrigger({ chars: { "/": "slash", "@": "mention" }, spaced: ["mention"] }), Priority.high), defineBasicExtension());
type Page = EditorInstance<NonNullable<typeof extension._typing>>;

const blocks = [
  { label: "Heading 1", run: (e: Page) => e.commands.toggleHeading({ level: 1 }) },
  { label: "Heading 2", run: (e: Page) => e.commands.toggleHeading({ level: 2 }) },
  { label: "Quote", run: (e: Page) => e.commands.toggleBlockquote() },
];

let editor: Page;
function App({ content = "<p></p>" }: { content?: string }) {
  const made = useEditor({ extension, defaultContent: content });
  editor = made;
  return (
    <Editor.Root editor={made}>
      <Editor.Content />
      <SuggestionMenu.Root kind="slash" items={blocks} onSelect={(item) => item.run(made)}>
        <SuggestionMenu.Popup>
          {(items: typeof blocks) => (
            <>
              {items.map((item) => (
                <SuggestionMenu.Item key={item.label} item={item}>
                  {item.label}
                </SuggestionMenu.Item>
              ))}
              <SuggestionMenu.Empty>No results</SuggestionMenu.Empty>
            </>
          )}
        </SuggestionMenu.Popup>
      </SuggestionMenu.Root>
      <Toolbar.Root aria-label="Formatting">
        <Toolbar.Mark mark="strong">Bold</Toolbar.Mark>
        <Toolbar.Block node="heading" attrs={{ level: 1 }}>
          H1
        </Toolbar.Block>
      </Toolbar.Root>
      <BubbleMenu shouldShow={(s) => !s.selection.empty}>
        <span>bubble</span>
      </BubbleMenu>
    </Editor.Root>
  );
}

const type = (text: string) =>
  act(async () => {
    for (const ch of text) {
      const view = editor.view!;
      const { from, to } = view.state.selection;
      if (!view.someProp("handleTextInput", (f) => f(view, from, to, ch, () => view.state.tr.insertText(ch, from, to))))
        view.dispatch(view.state.tr.insertText(ch, from, to));
    }
  });
const press = (key: string) =>
  act(async () => {
    const view = editor.view!;
    view.someProp("handleKeyDown", (f) => f(view, new KeyboardEvent("keydown", { key })));
  });

test("`/` opens the menu; typing narrows it; the arrows and Enter pick; the `/query` goes", async () => {
  render(<App />);
  await act(async () => {});
  expect(screen.queryByRole("listbox")).toBe(null);
  await type("/");
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Heading 1", "Heading 2", "Quote"]);
  expect(editor.view!.dom.getAttribute("aria-controls")).toBe(screen.getByRole("listbox").id);
  await type("head");
  expect(screen.getAllByRole("option")).toHaveLength(2);
  expect(screen.getByRole("option", { selected: true }).textContent).toBe("Heading 1");
  await press("ArrowDown");
  expect(screen.getByRole("option", { selected: true }).textContent).toBe("Heading 2");
  expect(editor.view!.dom.getAttribute("aria-activedescendant")).toBe(screen.getByRole("option", { selected: true }).id);
  await press("Enter");
  expect(screen.queryByRole("listbox")).toBe(null);
  expect(editor.state.doc.toString()).toBe("doc(heading)");
  expect(editor.state.doc.firstChild!.attrs.level).toBe(2);
  expect(editor.view!.dom.hasAttribute("aria-controls")).toBe(false);
});

test("a click picks; nothing matching shows Empty, and Escape closes", async () => {
  render(<App />);
  await act(async () => {});
  await type("/quo");
  await act(async () => {
    fireEvent.click(screen.getByRole("option", { name: "Quote" }));
  });
  expect(editor.state.doc.toString()).toBe("doc(blockquote(paragraph))");
  await type("/zzz");
  expect(screen.getByText("No results")).toBeTruthy();
  await press("Escape");
  expect(screen.queryByRole("listbox")).toBe(null);
  expect(editor.state.doc.textContent).toBe("/zzz");
});

test("toolbar buttons show what's on and run commands; the arrows move between them", async () => {
  render(<App content="<p>hello</p>" />);
  await act(async () => {});
  const bold = screen.getByRole("button", { name: "Bold" });
  const h1 = screen.getByRole("button", { name: "H1" });
  expect(screen.getByRole("toolbar").getAttribute("aria-orientation")).toBe("horizontal");
  await act(async () => {
    editor.view!.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 6)));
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
  expect(editor.state.doc.toString()).toBe('doc(heading(strong("hello")))');
  expect(h1.getAttribute("aria-pressed")).toBe("true");
  bold.focus();
  fireEvent.keyDown(bold, { key: "ArrowRight" });
  expect(document.activeElement).toBe(h1);
  fireEvent.keyDown(h1, { key: "ArrowRight" });
  expect(document.activeElement).toBe(bold);
});

test("the bubble menu shows over a selection while the editor has focus", async () => {
  render(<App content="<p>hello</p>" />);
  await act(async () => {});
  expect(screen.queryByText("bubble")).toBe(null);
  await act(async () => {
    editor.view!.dom.focus();
    fireEvent.focus(editor.view!.dom);
    editor.view!.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 1, 6)));
  });
  expect(screen.getByText("bubble")).toBeTruthy();
  await act(async () => {
    editor.view!.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, 3)));
  });
  expect(screen.queryByText("bubble")).toBe(null);
});
