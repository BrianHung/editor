import { expect, test } from "vitest";
import { builders, markdown } from "./setup";
const { m, text, doc, p } = builders();

// Bold, then bold-italic, then italic: written "**ab*cd****ef*", whose "****" run CommonMark reads
// as literal asterisks, so the bold is lost (prosemirror-markdown's writer; the editor's toolbar
// makes this doc in two clicks).
test("bold → bold+italic → italic round-trips", () => {
  const d = doc(p(text("ab", m("strong")), text("cd", m("strong"), m("em")), text("ef", m("em"))));
  const written = markdown.serialize(d);
  expect(markdown.parse(written).toJSON(), written).toEqual(d.toJSON());
});
