import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { characterCount } from "../src";

let current: ReturnType<typeof setup> | undefined;
afterEach(() => current?.destroy());

test("a letter typed into a word over the word limit goes in", () => {
  // over a word limit, typing a letter into a word adds no word and goes in: characters have no limit
  // Loaded over the limit (the app's content, or a peer's): three words, two allowed.
  const { view } = (current = setup(union(basicSetup(), characterCount({ maxWords: 2 })), "<p>one two three</p>"));
  view.dispatch(view.state.tr.insertText("s", 14));
  expect(view.state.doc.textContent).toBe("one two threes");
});
