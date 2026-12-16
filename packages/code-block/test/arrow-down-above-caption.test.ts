// @vitest-environment jsdom
import { defineBasicExtension } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { union } from "@editor-components/core";
import { leaveCodeBelow, leaveCodeOnArrowDown } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

// ↓ on the last line of captioned code goes into the caption right below: `leaveCodeBelow` asks
// whether the code block ends the document, not its figure.
test("↓ on the last line of captioned code doesn't jump over its caption", () => {
  const { view, doc } = (current = setup(union(defineBasicExtension(), leaveCodeOnArrowDown()), "<p>x</p>"));
  const { code_figure, code_block, code_caption, paragraph } = view.state.schema.nodes;
  const figure = code_figure!.create(null, [code_block!.create(null, view.state.schema.text("a")), code_caption!.create(null, view.state.schema.text("cap"))]);
  view.dispatch(view.state.tr.replaceWith(0, view.state.doc.content.size, [paragraph!.create(), figure]));
  // The end of the code: paragraph (2), figure open (1), code open (1), "a".
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 5)));
  expect(view.state.selection.$from.parent.type.name).toBe("code_block");
  // Without the view: jsdom has no layout for `endOfTextblock`, which is true on this one line anyway.
  expect(leaveCodeBelow(view.state, view.dispatch)).toBe(false);
  expect(doc()).toBe('doc(paragraph, code_figure(code_block("a"), code_caption("cap")))');
});
