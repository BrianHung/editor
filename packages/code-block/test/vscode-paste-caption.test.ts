import { basicSetup } from "@editor-components/basic";
import { setup, tagged } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { codeBlock } from "../src";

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
