import { defineBasicExtension } from "@editor-components/basic";
import { defineComposer } from "@editor-components/composer";
import { type EditorMode, type Extension, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { definePageTitle } from "@editor-components/page";
import { definePageMarkdown } from "@editor-components/page/markdown";
import { Editor, useEditorView } from "@editor-components/react";
import { setup } from "@editor-components/test-utils";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { TextSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { afterEach, expect, test, vi } from "vitest";
import { CopyToComposer } from "../apps/demo/registry/ai-chat";
import { AiEdit, insertMarkdown, replyActions } from "../apps/demo/registry/ai-edit";
import { defineMessageView } from "../apps/demo/registry/message";
import { MessageComposer, useFilePicker } from "../apps/demo/registry/message-composer";
import { mockChatTransport } from "../apps/demo/registry/mock-chat-transport";

afterEach(cleanup);

// jsdom has no ResizeObserver, which a menu's scroll fade uses.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const page = (): Extension => union(definePageTitle(), definePageMarkdown(), defineBasicExtension(), defineExtensionsMarkdown());

/** An editor on `html` with "two" selected in its last paragraph. */
function selectingTwo(extension: Extension, html: string) {
  const editor = setup(extension, html);
  const { doc } = editor.view.state;
  let from = 0;
  doc.descendants((node, pos) => {
    const at = node.isText ? (node.text ?? "").indexOf("two") : -1;
    if (at >= 0) from = pos + at;
  });
  editor.view.dispatch(editor.view.state.tr.setSelection(TextSelection.create(doc, from, from + 3)));
  return editor;
}

test("Ask AI's Replace keeps the paragraph around the selection on a page with a title", () => {
  const { view, doc, destroy } = selectingTwo(page(), "<h1 data-node='title'>Notes</h1><p>one two three</p>");
  insertMarkdown(view, "**2**", "replace");
  expect(doc()).toBe('doc(title("Notes"), paragraph("one ", strong("2"), " three"))');
  destroy();
});

test("Ask AI leaves the selection when the reply is empty", () => {
  const { view, doc, destroy } = selectingTwo(union(defineBasicExtension(), defineExtensionsMarkdown()), "<p>one two three</p>");
  insertMarkdown(view, "", "replace");
  insertMarkdown(view, "  \n", "below");
  expect(doc()).toBe('doc(paragraph("one two three"))');
  destroy();
});

test("a failed or empty reply offers only Try again and Discard", () => {
  expect(replyActions("error", "")).toEqual(["again", "discard"]);
  expect(replyActions("error", "half a re")).toEqual(["again", "discard"]);
  expect(replyActions("ready", "")).toEqual(["again", "discard"]);
  expect(replyActions("ready", "An answer")).toEqual(["replace", "below", "again", "discard"]);
  expect(replyActions("streaming", "An ans")).toEqual([]);
});

/** Hands the editor's view out, once it has one. */
function Grab({ onView }: { onView: (view: EditorView) => void }) {
  const view = useEditorView();
  if (view) onView(view);
  return null;
}

function AskAi({ mode, onView }: { mode: EditorMode; onView: (view: EditorView) => void }) {
  return (
    <Editor.Root extension={union(defineBasicExtension(), defineExtensionsMarkdown())} defaultContent="<p>one two three</p>" mode={mode}>
      <Editor.Content />
      <Grab onView={onView} />
      <AiEdit transport={mockChatTransport({ reply: () => "2", delay: 0 })}>
        <AiEdit.Trigger />
      </AiEdit>
    </Editor.Root>
  );
}

test.each([
  ["edit", true],
  ["view", false],
  ["comment", false],
] as const)("Ask AI in %s mode opens: %s", async (mode, opens) => {
  let view: EditorView | undefined;
  render(<AskAi mode={mode} onView={(v) => (view = v)} />);
  await act(async () => {
    const state = view!.state;
    view!.dispatch(state.tr.setSelection(TextSelection.create(state.doc, 5, 8)));
  });
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Ask AI" }));
  });
  expect(!!screen.queryByRole("dialog", { name: "Ask AI" })).toBe(opens);
});

test("MessageComposer.Attach shows only in a box that takes files, and a picker into one that doesn't warns", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  render(<AttachBox attachments />);
  expect(screen.getByRole("button", { name: "Attach files" })).toBeTruthy();
  cleanup();
  render(<AttachBox attachments={false} />);
  expect(screen.queryByRole("button", { name: "Attach files" })).toBeNull();
  const input = screen.getByTestId("picker").querySelector("input")!;
  fireEvent.change(input, { target: { files: [new File(["hi"], "a.txt")] } });
  expect(warn).toHaveBeenCalledWith(expect.stringMatching(/attachments: true/));
  warn.mockRestore();
});

/** A message box with Attach and a picker of the app's own, taking files or not. */
function AttachBox({ attachments }: { attachments: boolean }) {
  return (
    <Editor.Root extension={union(defineComposer({ attachments }), defineMessageView())}>
      <MessageComposer>
        <MessageComposer.Content />
        <MessageComposer.Attach />
        <Picker />
      </MessageComposer>
    </Editor.Root>
  );
}

/** A picker of the app's own, from `useFilePicker`. */
function Picker() {
  const [, input] = useFilePicker();
  return <span data-testid="picker">{input}</span>;
}

test("Copy to composer puts a reply in the box as a paste would: code with its language, a list, marks, a table as its Markdown", async () => {
  const reply = ["Use **this**:", "", "```ts", "const a = 1;", "```", "", "- one", "- two", "", "| A | B |", "| - | - |", "| 1 | 2 |"].join("\n");
  let view: EditorView | undefined;
  render(
    <Editor.Root extension={union(defineComposer(), defineMessageView())}>
      <MessageComposer>
        <MessageComposer.Content />
      </MessageComposer>
      <Grab onView={(v) => (view = v)} />
      <CopyToComposer markdown={reply} />
    </Editor.Root>,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Copy to composer" }));
  });
  const doc = view!.state.doc;
  expect(doc.toString()).toContain('paragraph("Use ", strong("this"), ":")');
  expect(doc.toString()).toContain('code_block("const a = 1;")');
  let language = "";
  doc.descendants((node) => {
    if (node.type.name === "code_block") language = node.attrs.language;
  });
  expect(language).toBe("typescript");
  expect(doc.textContent).toContain("onetwo");
  expect(doc.toString()).toContain('paragraph("| A | B |"), paragraph("| - | - |"), paragraph("| 1 | 2 |")');
});
