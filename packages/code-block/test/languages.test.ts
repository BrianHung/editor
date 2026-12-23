import { stateOf } from "@editor-components/test-utils";
import { basicSetup } from "@editor-components/basic";
import { markdownOf } from "@editor-components/markdown";
import type { EditorState } from "prosemirror-state";
import { expect, test, describe } from "vitest";
import { codeBlock } from "../src";

describe("fence characters", () => {
  // Spaces become hyphens; so must every other character a fence's info string can't hold, as the
  // fence writes the language bare. A backtick ends a backtick fence's info string, so the block
  // reads back as a paragraph and an empty code block: the code is lost to its block. A `{` starts the
  // attribute list, so the language reads back cut there.
  const roundTrip = (language: string) => {
    const state = stateOf(basicSetup(), ({ doc, pre }) => doc(pre("x")));
    let next: EditorState = state;
    codeBlock.setLanguage(language, 0)(state, (tr) => (next = state.apply(tr)));
    const markdown = markdownOf(next);
    return { before: next.doc, after: markdown.parse(markdown.serialize(next.doc)) };
  };

  test("a language with a backtick survives Markdown", () => {
    const { before, after } = roundTrip("a`b");
    expect(after.toString()).toBe(before.toString());
  });

  test("a language with a brace survives Markdown", () => {
    const { before, after } = roundTrip("c{x}");
    expect(after.firstChild!.attrs.language).toBe(before.firstChild!.attrs.language);
  });
});

describe("a space after the language", () => {
  // `normalizeCodeLanguage` keeps inner spaces, and the fence writes the language bare, so a language
  // with a space ("Objective C", from an agent or a page's `data-language`) reads back as its first word.
  test("a language with a space survives a Markdown round trip", () => {
    const state = stateOf(basicSetup(), ({ doc, pre }) => doc(pre("x")));
    let next: EditorState = state;
    codeBlock.setLanguage("Objective C", 0)(state, (tr) => (next = state.apply(tr)));
    const markdown = markdownOf(next);
    const back = markdown.parse(markdown.serialize(next.doc));
    expect(back.firstChild!.attrs.language).toBe(next.doc.firstChild!.attrs.language);
  });
});
