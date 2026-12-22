import { union } from "@editor-components/core";
import { basicSetup } from "@editor-components/basic";
import { table } from "@editor-components/table";
import { setup } from "@editor-components/test-utils";
import { afterEach, expect, test } from "vitest";
import { blockSelection, isBlockSelection } from "../src";

const extension = union(basicSetup(), table(), blockSelection({ marquee: false }));
let ed: ReturnType<typeof setup> | undefined;
afterEach(() => ed?.destroy());

// A table's rows and cells move as lines, but the table itself is a block: ↑/↓ over selected blocks
// go past it, and Shift-↑/↓ grow over it.
test("↓ and Shift-↑ over selected blocks treat a table as a block", () => {
  ed = setup(extension, ({ doc, p, table, td, tr }) => doc(p("A"), table(tr(td(p("a")), td(p("b")))), p("C")));
  const { view, press, select } = ed;
  const texts = () => (isBlockSelection(view.state.selection) ? view.state.selection.blocks.map((b) => b.node.textContent) : null);
  select(1);
  press("Escape");
  expect(texts()).toEqual(["A"]);
  press("ArrowDown");
  expect(texts()).toEqual(["ab"]);

  select(view.state.doc.content.size - 2);
  press("Escape");
  press("Shift-ArrowUp");
  expect(texts()).toEqual(["ab", "C"]);
});
