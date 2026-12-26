import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { afterEach, expect, test, describe } from "vitest";
import { Slice } from "prosemirror-model";
import { TextSelection, AllSelection, NodeSelection } from "prosemirror-state";
import { codeBlock } from "../src";

describe("one word from a code editor", () => {
  const b = tagged(basicSetup());

  let current: ReturnType<typeof setup> | undefined;
  afterEach(() => current?.destroy());

  const vscodePaste = (view: ReturnType<typeof setup>["view"], text: string) => {
    const event = Object.assign(new Event("paste"), {
      clipboardData: { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"typescript"}', "text/plain": text })[t] ?? "" },
    }) as unknown as ClipboardEvent;
    view.pasteText(text, event);
  };

  // VS Code puts `vscode-editor-data` on the clipboard for every copy, a selected identifier included.
  // Pasted mid-sentence, a name copied from the editor splits the paragraph around a one-line code
  // block, where it should go in as text (Notion and Slack paste a fragment inline; only lines are code).
  test("one word from a code editor pastes inline", () => {
    const { view, doc, select } = (current = setup(basicSetup(), b.doc(b.p("call it now"))));
    // Over "it".
    select(6, 8);
    vscodePaste(view, "fetchUser");
    expect(doc()).toBe('doc(paragraph("call fetchUser now"))');
  });

  test("lines from a code editor paste as a code block", () => {
    const { view, doc, select } = (current = setup(basicSetup(), b.doc(b.p("call it now"))));
    select(6, 8);
    vscodePaste(view, "a();\nb();");
    expect(doc()).toContain('code_block("a();\\nb();")');
  });
});

describe("into a caption", () => {
  const b = tagged(basicSetup());

  test("code pasted in a caption doesn't split the figure", () => {
    // code copied from VS Code and pasted in a code block's caption doesn't split the figure
    const { view, destroy } = setup(basicSetup(), b.doc(b.pre("x"), b.p("end")));
    codeBlock.setCaption("note", 0)(view.state, view.dispatch);
    const captionStart = 1 + view.state.doc.firstChild!.firstChild!.nodeSize + 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, captionStart + 2)));
    const event = Object.assign(new Event("paste"), {
      clipboardData: { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"python"}', "text/plain": "a = 1" })[t] ?? "" },
    }) as unknown as ClipboardEvent;
    view.someProp("handlePaste", (f) => f(view, event, Slice.empty, false));
    const figures = view.state.doc.content.content.filter((n) => n.type.name === "code_figure");
    // One figure, its code untouched; no empty code block split off below it.
    expect(figures).toHaveLength(1);
    expect(figures[0]!.firstChild!.textContent).toBe("x");
    destroy();
  });
});

describe("into a list", () => {
  const b = tagged(basicSetup());

  // The paste checks that a code block could *replace* the cursor's paragraph. A list item's first
  // child must be a paragraph, so code from VS Code pasted in a list item falls through to the
  // default paste and comes in as paragraphs, its language lost, though the item can hold a code
  // block after its first paragraph (where `replaceSelectionWith` would put it).
  test("code pasted in a list item becomes a code block", () => {
    const { view, doc, destroy } = setup(basicSetup(), b.doc(b.ul(b.li(b.p("item")))));
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5)));
    const text = "const a = 1;\n  b";
    const event = Object.assign(new Event("paste"), {
      clipboardData: { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"typescript"}', "text/plain": text })[t] ?? "" },
    }) as unknown as ClipboardEvent;
    view.pasteText(text, event);
    expect(doc()).toContain('code_block("const a = 1;\\n  b")');
    destroy();
  });
});

describe("at the top level", () => {
  const b = tagged(basicSetup());

  let current: ReturnType<typeof setup> | undefined;
  afterEach(() => current?.destroy());

  const vscodePaste = (view: ReturnType<typeof setup>["view"], text: string) => {
    const event = Object.assign(new Event("paste"), {
      clipboardData: { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"typescript"}', "text/plain": text })[t] ?? "" },
    }) as unknown as ClipboardEvent;
    view.pasteText(text, event);
  };

  // Code from VS Code pasted where the selection doesn't start in a textblock (select all, a selected
  // top-level node) has no textblock to stand in for: it replaces the selection.
  test("code pasted over select-all replaces the document", () => {
    const { view, doc } = (current = setup(basicSetup(), b.doc(b.p("one"), b.p("two"))));
    view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
    expect(() => vscodePaste(view, "const a = 1;")).not.toThrow();
    expect(doc()).toContain('code_block("const a = 1;")');
  });

  test("code pasted over a selected divider replaces it", () => {
    const { view, doc } = (current = setup(basicSetup(), ({ doc, hr, p }) => doc(p("one"), hr(), p("two"))));
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, 5)));
    expect(() => vscodePaste(view, "const a = 1;")).not.toThrow();
    expect(doc()).toContain('code_block("const a = 1;")');
  });
});
