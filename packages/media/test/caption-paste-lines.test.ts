import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineImage } from "../src";

test("lines pasted in an image's caption join into its one line", () => {
  const { view, destroy } = setup(
    union(defineBasicExtension(), defineImage()),
    '<figure data-node="image"><img src="https://cdn.example/a.png"><figcaption>note</figcaption></figure><p>end</p>',
  );
  expect(view.state.doc.firstChild!.type.name).toBe("image");
  view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, 3)));
  view.pasteText("a = 1\nb = 2", new Event("paste") as ClipboardEvent);
  expect(view.state.doc.childCount).toBe(2);
  expect(view.state.doc.firstChild!.textContent).toBe("noa = 1 b = 2te");
  destroy();
});
