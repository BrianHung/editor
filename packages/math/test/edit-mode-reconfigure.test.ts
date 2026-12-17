import { basicSetup } from "@editor-components/basic";
import { Compartment, union } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { math, mathEditingOf, openMathAt } from "../src";

test("math({ edit }) reconfigured in a compartment edits equations the new way", () => {
  const slot = Compartment.define();
  const { view, run, destroy } = setup(union(basicSetup(), slot.of(math({ edit: "popover" }))), "<p>a</p>");
  view.dispatch(view.state.tr.insert(2, view.state.schema.nodes.math_inline!.create(null, view.state.schema.text("x^2"))));
  view.updateState(slot.reconfigure(view.state, math({ edit: "in-place" })));
  run(openMathAt(2, { select: "end" }));
  // In place, the cursor goes into the source; observed: the equation is selected whole, as a popover opens it.
  expect(view.state.selection).toBeInstanceOf(TextSelection);
  expect(view.state.selection).not.toBeInstanceOf(NodeSelection);
  expect(mathEditingOf(view.state)?.edit).toBe("in-place");
  destroy();
});
