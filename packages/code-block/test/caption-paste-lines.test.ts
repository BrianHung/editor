import { union } from "@editor-components/core";
import { doc } from "@editor-components/extensions/doc";
import { paragraph } from "@editor-components/extensions/paragraph";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { codeBlock, setCodeCaption } from "../src";

// Lines pasted in a caption (from VS Code, in either mode, or as plain text) join into its one line,
// rather than carrying the caption's tail out of the figure into a paragraph after it.
test.each([
  ["VS Code, code", "code", '{"mode":"python"}'],
  ["VS Code, lines", "lines", '{"mode":"python"}'],
  ["plain text", "code", ""],
] as const)("%s: lines pasted in a caption stay in it", (_name, pasteFromEditor, vscode) => {
  const { view, destroy } = setup(union(doc(), paragraph(), codeBlock({ pasteFromEditor })), "<pre><code>x</code></pre><p>end</p>");
  setCodeCaption("note", 0)(view.state, view.dispatch);
  const captionStart = 1 + view.state.doc.firstChild!.firstChild!.nodeSize + 1;
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, captionStart + 2)));
  const text = "a = 1\nb = 2";
  const event = Object.assign(new Event("paste"), {
    clipboardData: { getData: (t: string) => ({ "vscode-editor-data": vscode, "text/plain": text })[t] ?? "" },
  }) as unknown as ClipboardEvent;
  // ProseMirror's own paste path: the plugins' handlePaste, then the default.
  view.pasteText(text, event);
  const { doc: content } = view.state;
  expect(content.childCount).toBe(2);
  expect(content.firstChild!.type.name).toBe("code_figure");
  expect(content.firstChild!.firstChild!.textContent).toBe("x");
  expect(content.firstChild!.lastChild!.textContent).toMatch(/^noa = 1\s*b = 2te$/);
  destroy();
});
