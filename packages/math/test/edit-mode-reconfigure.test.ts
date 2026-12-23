import { basicSetup } from "@editor-components/basic";
import { Compartment, union, StateEffect } from "@editor-components/core";
import { setup } from "@editor-components/test-utils";
import { NodeSelection, TextSelection } from "prosemirror-state";
import { expect, test } from "vitest";
import { math } from "../src";

test("a reconfigured math({ edit }) edits the new way", () => {
  const slot = Compartment.define("slot");
  const { view, run, destroy } = setup(union(basicSetup(), slot.of(math({ edit: "popover" }))), ({ doc, p }) => doc(p("a")));
  view.dispatch(view.state.tr.insert(2, view.state.schema.nodes.math_inline!.create(null, view.state.schema.text("x^2"))));
  view.dispatch(StateEffect.add(view.state.tr, slot.reconfigure(math({ edit: "in-place" }))));
  run(math.openAt(2, { select: "end" }));
  // In place, the cursor goes into the source; observed: the equation is selected whole, as a popover opens it.
  expect(view.state.selection).toBeInstanceOf(TextSelection);
  expect(view.state.selection).not.toBeInstanceOf(NodeSelection);
  expect(math.editingOf(view.state)?.edit).toBe("in-place");
  destroy();
});
