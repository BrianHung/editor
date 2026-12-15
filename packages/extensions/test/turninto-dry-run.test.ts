import { defineBasicExtension } from "@editor-components/basic";
import { stateOf, tagged } from "@editor-components/test-utils";
import type { Node } from "prosemirror-model";
import { EditorState, Selection, SelectionRange } from "prosemirror-state";
import type { Mapping } from "prosemirror-transform";
import { expect, test, vi } from "vitest";
import { turnInto } from "../src/block-types";
import { toggleBulletList } from "../src/list";

/** A selection of whole blocks, as a block selection is: neither text, node nor all. */
class Blocks extends Selection {
  constructor(doc: Node, from: number, to: number) {
    super(doc.resolve(from), doc.resolve(to), [new SelectionRange(doc.resolve(from), doc.resolve(to))]);
  }
  map(doc: Node, mapping: Mapping): Selection {
    return new Blocks(doc, mapping.map(this.from), mapping.map(this.to));
  }
  eq(other: Selection) {
    return other instanceof Blocks && other.from === this.from && other.to === this.to;
  }
  toJSON() {
    return { type: "blocks", from: this.from, to: this.to };
  }
}

const extension = defineBasicExtension();
const { doc, p } = tagged(extension);

test("turnInto asked without dispatch makes no state", () => {
  const base = stateOf(extension, doc(p("one"), p("two")));
  const state = base.apply(base.tr.setSelection(new Blocks(base.doc, 0, base.doc.content.size)));
  const apply = vi.spyOn(EditorState.prototype, "apply");
  const answer = turnInto(toggleBulletList, { into: "bullet_list", children: true })(state);
  expect(answer).toBe(true);
  expect(apply).not.toHaveBeenCalled();
});
