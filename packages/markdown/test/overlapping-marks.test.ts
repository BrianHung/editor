import { expect, test } from "vitest";
import { builders, markdown } from "./setup";
const { m, text, doc, p } = builders();

// Bold, then bold-italic, then italic was written "**ab*cd****ef*", whose "****" run CommonMark reads
// as literal asterisks, so the bold was lost (prosemirror-markdown's writer; the editor's toolbar
// makes this doc in two clicks).
test.each([
  [
    "bold → bold+italic → italic",
    [
      ["ab", ["strong"]],
      ["cd", ["strong", "em"]],
      ["ef", ["em"]],
    ],
  ],
  [
    "italic → bold+italic → bold",
    [
      ["ab", ["em"]],
      ["cd", ["strong", "em"]],
      ["ef", ["strong"]],
    ],
  ],
  [
    "italic, bold inside it, italic again",
    [
      ["ab", ["em"]],
      ["cd", ["strong", "em"]],
      ["ef", ["em"]],
    ],
  ],
  [
    "bold → bold+italic → italic, then words",
    [
      ["ab", ["strong"]],
      ["cd", ["strong", "em"]],
      ["ef", ["em"]],
      [" gh", []],
    ],
  ],
] as const)("%s round-trips", (_, runs) => {
  const d = doc(p(...runs.map(([t, marks]) => text(t, ...marks.map((name) => m(name))))));
  const written = markdown.serialize(d);
  expect(markdown.parse(written).toJSON(), written).toEqual(d.toJSON());
});
