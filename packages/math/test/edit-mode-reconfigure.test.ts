import { defineBasicExtension } from "@editor-components/basic";
import { defineCompartment, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { defineMath, mathEditingOf, openMathAt } from "../src";

test("defineMath({ edit }) reconfigured in a compartment edits equations the new way", () => {
  const slot = defineCompartment();
  const { view, run, destroy } = setup(union(defineBasicExtension(), slot.of(defineMath({ edit: "popover" }))), "<p>a</p>");
  view.dispatch(view.state.tr.insert(2, view.state.schema.nodes.math_inline!.create(null, view.state.schema.text("x^2"))));
  view.updateState(slot.reconfigure(view.state, defineMath({ edit: "in-place" })));
  run(openMathAt(2, { select: "end" }));
  // In place, the cursor goes into the source; observed: the equation is selected whole, as a popover opens it.
  expect(view.state.selection).toBeInstanceOf(TextSelection);
  expect(view.state.selection).not.toBeInstanceOf(NodeSelection);
  expect(mathEditingOf(view.state)?.edit).toBe("in-place");
  destroy();
});
