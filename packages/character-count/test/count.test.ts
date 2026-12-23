import { StateEffect, union } from "@editor-components/core";

import { basicSetup } from "@editor-components/basic";
import { mentions } from "@editor-components/mentions";
import { setup, tagged } from "@editor-components/test-utils";
import { TextSelection } from "prosemirror-state";
import { afterEach, expect, test } from "vitest";
import { characterCountOf, characterCount } from "../src";
import { remoteEffect } from "@editor-components/core/binding";

const b = tagged(basicSetup());

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("counts characters and words as people read them", () => {
  // counts characters as people do and words across blocks; a mention counts as it reads
  const { view } = (current = setup(
    union(basicSetup(), mentions()),
    `<p>Hi <span data-node="mention" data-kind="person" data-id="1">Ada</span> 👋🏽</p><p>naïve café</p><p>日本語のテキスト</p>`,
  ));
  const { doc } = view.state;
  // "Hi @Ada 👋🏽" is 9, "naïve café" 10, the Japanese 8; blocks add nothing between them.
  // Words: Hi, Ada, naïve, café, and the Japanese as 日本語, の, テキスト.
  expect(characterCount.countText(doc)).toEqual({ characters: 27, words: 7 });
  view.dispatch(view.state.tr.setSelection(TextSelection.create(doc, 1, 3)));
  expect(characterCountOf(view.state)).toEqual({ characters: 27, words: 7, selection: { characters: 2, words: 1 }, maxCharacters: null, maxWords: null });
});

test("a limit stops typing past it but allows shortening", () => {
  const { view } = (current = setup(union(basicSetup(), characterCount({ maxCharacters: 5 })), b.doc(b.p("abcd"))));
  view.dispatch(view.state.tr.insertText("e", 5));
  expect(view.state.doc.textContent).toBe("abcde");
  view.dispatch(view.state.tr.insertText("f", 6));
  expect(view.state.doc.textContent).toBe("abcde");
  // Another peer's change, and text being composed, go through; then deleting still works.
  view.dispatch(StateEffect.add(view.state.tr.insertText("xy", 6), remoteEffect.of(true)));
  view.dispatch(view.state.tr.insertText("z", 8).setMeta("composition", 1));
  expect(view.state.doc.textContent).toBe("abcdexyz");
  view.dispatch(view.state.tr.delete(7, 8));
  expect(view.state.doc.textContent).toBe("abcdexz");
});

test("a word limit counts words; the lowest limit holds", () => {
  const extension = union(basicSetup(), characterCount({ maxWords: 3 }), characterCount({ maxWords: 2, maxCharacters: 100 }));
  const { view } = (current = setup(extension, b.doc(b.p("one"))));
  view.dispatch(view.state.tr.insertText(" two", 4));
  view.dispatch(view.state.tr.insertText(" three", 8));
  expect(view.state.doc.textContent).toBe("one two");
  expect(characterCountOf(view.state)).toMatchObject({ maxCharacters: 100, maxWords: 2 });
});

test("an edit counts only the block it changed again", () => {
  const { view } = (current = setup(basicSetup(), b.doc(b.p("one two"), b.ul(b.li(b.p("three"))), b.p("four"))));
  expect(characterCount.countText(view.state.doc)).toEqual({ characters: 16, words: 4 });
  const segment = Intl.Segmenter.prototype.segment;
  const segmented: string[] = [];
  Intl.Segmenter.prototype.segment = function (this: Intl.Segmenter, input: string) {
    segmented.push(input);
    return segment.call(this, input);
  };
  try {
    view.dispatch(view.state.tr.insertText(" five", view.state.doc.content.size - 1));
    expect(characterCount.countText(view.state.doc)).toEqual({ characters: 21, words: 5 });
  } finally {
    Intl.Segmenter.prototype.segment = segment;
  }
  expect(new Set(segmented)).toEqual(new Set(["four five"]));
});
