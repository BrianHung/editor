import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { Slice } from "prosemirror-model";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineImage } from "../src";

test("code copied from VS Code and pasted in an image's caption doesn't split the image in two", () => {
  const { view, destroy } = setup(
    union(defineBasicExtension(), defineImage()),
    '<figure data-node="image"><img src="https://a.example/x.png"><figcaption>note</figcaption></figure><p>end</p>',
  );
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  const event = Object.assign(new Event("paste"), {
    clipboardData: { getData: (t: string) => ({ "vscode-editor-data": '{"mode":"python"}', "text/plain": "a = 1" })[t] ?? "" },
  }) as unknown as ClipboardEvent;
  view.someProp("handlePaste", (f) => f(view, event, Slice.empty));
  expect(view.state.doc.content.content.filter((n) => n.type.name === "image")).toHaveLength(1);
  destroy();
});
