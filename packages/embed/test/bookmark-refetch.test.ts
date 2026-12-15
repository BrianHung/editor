import { defineBasicExtension } from "@editor-components/basic";
import { union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineEmbed, insertBookmark } from "../src";

test("typing in the caption of a bookmark whose lookup failed doesn't look its link up again on every keystroke", async () => {
  const asked: string[] = [];
  const { view, destroy } = setup(
    union(
      defineBasicExtension(),
      defineEmbed({
        fetchBookmark: (url) => {
          asked.push(url);
          return Promise.reject(new Error("offline"));
        },
      }),
    ),
    "<p></p>",
  );
  insertBookmark("https://example.com/")(view.state, view.dispatch);
  for (let i = 0; i < 5; i++) await Promise.resolve();
  expect(asked).toHaveLength(1);
  // Type three letters in its caption.
  for (const ch of "abc") {
    const end = view.state.doc.firstChild!.nodeSize - 1;
    view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, end)).insertText(ch));
    for (let i = 0; i < 5; i++) await Promise.resolve();
  }
  expect(view.state.doc.firstChild!.textContent).toBe("abc");
  expect(asked).toHaveLength(1);
  destroy();
});
