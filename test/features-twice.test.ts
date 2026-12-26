import { basicSetup } from "@editor-components/basic";
import { createState, markSpecs } from "@editor-components/core";
import { bold } from "@editor-components/extensions/bold";
import { color } from "@editor-components/extensions/color";
import { history } from "@editor-components/extensions/history";
import { expect, test } from "vitest";

// As CodeMirror's `history()` added twice: a feature gives the same parts each time, taken once.
test("a feature basicSetup has can be added again", () => {
  const state = createState([basicSetup(), color(), history(), bold()]);
  expect(state.plugins.length).toBe(createState(basicSetup()).plugins.length);
  expect(createState([basicSetup(), basicSetup()]).plugins.length).toBe(state.plugins.length);
});

test("two different specs under one name still conflict", () => {
  expect(() => createState([basicSetup(), markSpecs.of({ color: { toDOM: () => ["span", 0] } })])).toThrow(RangeError);
});
