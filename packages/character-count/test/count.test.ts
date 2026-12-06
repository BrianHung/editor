import { union } from "@editor-components/core";
import { defineBasicExtension } from "@editor-components/extensions";
import { defineMentions } from "@editor-components/mentions";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { countSelection, countText, defineCharacterCount } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("counts characters as people do and words across blocks; a mention counts as it reads", () => {
  const { view } = (current = setup(
    union(defineBasicExtension(), defineMentions()),
    `<p>Hi <span data-mention data-kind="person" data-id="1">Ada</span> 👋🏽</p><p>naïve café</p><p>日本語のテキスト</p>`,
  ));
  const { doc } = view.state;
  // "Hi @Ada 👋🏽" is 9, "naïve café" 10, the Japanese 8; blocks add nothing between them.
  // Words: Hi, Ada, naïve, café, and the Japanese as 日本語, の, テキスト.
  expect(countText(doc)).toEqual({ characters: 27, words: 7 });
  view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, 1, 3)));
  expect(countSelection(view.state)).toEqual({ characters: 2, words: 1 });
});

test("a limit stops typing past it, but lets a document over it get shorter", () => {
  const { view } = (current = setup(union(defineBasicExtension(), defineCharacterCount({ limit: 5 })), "<p>abcd</p>"));
  view.dispatch(view.state.tr.insertText("e", 5));
  expect(view.state.doc.textContent).toBe("abcde");
  view.dispatch(view.state.tr.insertText("f", 6));
  expect(view.state.doc.textContent).toBe("abcde");
  // A collaborator's change isn't refused; then deleting still works.
  view.dispatch(view.state.tr.insertText("xyz", 6).setMeta("addToHistory", false));
  expect(view.state.doc.textContent).toBe("abcdexyz");
  view.dispatch(view.state.tr.delete(7, 8));
  expect(view.state.doc.textContent).toBe("abcdexz");
});
