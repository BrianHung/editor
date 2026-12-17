import { addEffects, union } from "@editor-components/core";
import { remoteEffect } from "@editor-components/core/internal";
import { defineBasicExtension } from "@editor-components/basic";
import { defineMentions } from "@editor-components/mentions";
import { setup } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { characterCountOf, countText, defineCharacterCount } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("counts characters as people do and words across blocks; a mention counts as it reads", () => {
  const { view } = (current = setup(
    union(defineBasicExtension(), defineMentions()),
    `<p>Hi <span data-node="mention" data-kind="person" data-id="1">Ada</span> 👋🏽</p><p>naïve café</p><p>日本語のテキスト</p>`,
  ));
  const { doc } = view.state;
  // "Hi @Ada 👋🏽" is 9, "naïve café" 10, the Japanese 8; blocks add nothing between them.
  // Words: Hi, Ada, naïve, café, and the Japanese as 日本語, の, テキスト.
  expect(countText(doc)).toEqual({ characters: 27, words: 7 });
  view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, 1, 3)));
  expect(characterCountOf(view.state)).toEqual({ characters: 27, words: 7, selection: { characters: 2, words: 1 }, maxCharacters: null, maxWords: null });
});

test("a limit stops typing past it, but lets a document over it get shorter", () => {
  const { view } = (current = setup(union(defineBasicExtension(), defineCharacterCount({ maxCharacters: 5 })), "<p>abcd</p>"));
  view.dispatch(view.state.tr.insertText("e", 5));
  expect(view.state.doc.textContent).toBe("abcde");
  view.dispatch(view.state.tr.insertText("f", 6));
  expect(view.state.doc.textContent).toBe("abcde");
  // Another peer's change, and text being composed, go through; then deleting still works.
  view.dispatch(addEffects(view.state.tr.insertText("xy", 6), remoteEffect.of(true)));
  view.dispatch(view.state.tr.insertText("z", 8).setMeta("composition", 1));
  expect(view.state.doc.textContent).toBe("abcdexyz");
  view.dispatch(view.state.tr.delete(7, 8));
  expect(view.state.doc.textContent).toBe("abcdexz");
});

test("a word limit counts words, and the lowest of two limits holds", () => {
  const extension = union(defineBasicExtension(), defineCharacterCount({ maxWords: 3 }), defineCharacterCount({ maxWords: 2, maxCharacters: 100 }));
  const { view } = (current = setup(extension, "<p>one</p>"));
  view.dispatch(view.state.tr.insertText(" two", 4));
  view.dispatch(view.state.tr.insertText(" three", 8));
  expect(view.state.doc.textContent).toBe("one two");
  expect(characterCountOf(view.state)).toMatchObject({ maxCharacters: 100, maxWords: 2 });
});

test("an edit counts only the block it changed again", () => {
  const { view } = (current = setup(defineBasicExtension(), `<p>one two</p><ul><li><p>three</p></li></ul><p>four</p>`));
  expect(countText(view.state.doc)).toEqual({ characters: 16, words: 4 });
  const segment = Intl.Segmenter.prototype.segment;
  const segmented: string[] = [];
  Intl.Segmenter.prototype.segment = function (this: Intl.Segmenter, input: string) {
    segmented.push(input);
    return segment.call(this, input);
  };
  try {
    view.dispatch(view.state.tr.insertText(" five", view.state.doc.content.size - 1));
    expect(countText(view.state.doc)).toEqual({ characters: 21, words: 5 });
  } finally {
    Intl.Segmenter.prototype.segment = segment;
  }
  expect(new Set(segmented)).toEqual(new Set(["four five"]));
});
