import { defineBasicExtension } from "@editor-components/basic";
import { createState, union } from "@editor-components/core";
import { defineExtensionsMarkdown } from "@editor-components/extensions/markdown";
import { markdownOf } from "@editor-components/markdown";
import { collabPeers } from "@editor-components/test-utils";
import { undo } from "prosemirror-history";
import type { Node } from "prosemirror-model";
import { EditorState, type Transaction } from "prosemirror-state";
import { CellSelection, mergeCells, TableMap } from "prosemirror-tables";
import { describe, expect, test } from "vitest";
import { type TableLine, clearTableLine, defineTable, deleteTableLine, duplicateTableLine, insertTableLine, moveTableLine } from "../src";
import { defineTableMarkdown } from "../src/markdown";

const extension = union(defineBasicExtension(), defineTable(), defineExtensionsMarkdown(), defineTableMarkdown());
const base = createState(extension);
const { schema } = base;

/** A table of `rows` × `columns` cells named by where they are ("r0c1"), with a paragraph after it. */
function grid(rows: number, columns: number): Node {
  const { table, table_row, table_cell, paragraph } = schema.nodes;
  const row = (r: number) =>
    table_row!.create(
      null,
      Array.from({ length: columns }, (_, c) => table_cell!.create(null, schema.text(`r${r}c${c}`))),
    );
  return schema.node("doc", null, [
    table!.create(
      null,
      Array.from({ length: rows }, (_, r) => row(r)),
    ),
    paragraph!.create(),
  ]);
}

/** `doc` with the cells from slot (`top`, `left`) to (`bottom`, `right`) merged. */
function merged(doc: Node, top: number, left: number, bottom: number, right: number): EditorState {
  let state = EditorState.create({ doc, plugins: base.plugins });
  const map = TableMap.get(doc.firstChild!);
  state = state.apply(state.tr.setSelection(CellSelection.create(doc, 1 + map.map[top * map.width + left]!, 1 + map.map[bottom * map.width + right]!)));
  mergeCells(state, (tr) => (state = state.apply(tr)));
  return state;
}

/** The table's text, row by row, a merged cell's in its first slot. */
function rows(doc: Node): string[][] {
  const table = doc.firstChild!;
  const map = TableMap.get(table);
  return Array.from({ length: map.height }, (_, r) =>
    Array.from({ length: map.width }, (_, c) => {
      const slot = r * map.width + c;
      const pos = map.map[slot]!;
      const first = (r === 0 || map.map[slot - map.width] !== pos) && (c === 0 || map.map[slot - 1] !== pos);
      return first ? table.nodeAt(pos)!.textContent : "·";
    }),
  );
}

/** Every cell's text, in order. */
const cellsOf = (doc: Node) => {
  const out: string[] = [];
  doc.firstChild!.descendants((node) => {
    if (node.type.spec.tableRole === "cell") out.push(node.textContent);
    return node.type.spec.tableRole !== "cell";
  });
  return out.sort();
};

/** The menu's commands on a line, by name. */
const lineCommands = {
  before: (line: TableLine) => insertTableLine(0, line, "before"),
  after: (line: TableLine) => insertTableLine(0, line, "after"),
  duplicate: (line: TableLine) => duplicateTableLine(0, line),
  clear: (line: TableLine) => clearTableLine(0, line),
  delete: (line: TableLine) => deleteTableLine(0, line),
};

describe("moveTableLine", () => {
  test("a row spanned by a merged cell moves with the rows it spans, and past a target's merged rows; nothing throws, in the dry run or the run", () => {
    // r0c0 spans rows 0 and 1.
    const state = merged(grid(4, 2), 0, 0, 1, 0);
    expect(rows(state.doc)).toEqual([
      ["r0c0r1c0", "r0c1"],
      ["·", "r1c1"],
      ["r2c0", "r2c1"],
      ["r3c0", "r3c1"],
    ]);
    let after = state;
    expect(moveTableLine(0, { axis: "row", index: 1 }, 3)(state)).toBe(true);
    moveTableLine(0, { axis: "row", index: 1 }, 3)(state, (tr) => (after = state.apply(tr)));
    expect(rows(after.doc)).toEqual([
      ["r2c0", "r2c1"],
      ["r3c0", "r3c1"],
      ["r0c0r1c0", "r0c1"],
      ["·", "r1c1"],
    ]);
    // Moved onto the merged rows from below: the row goes above both.
    moveTableLine(0, { axis: "row", index: 3 }, 1)(state, (tr) => (after = state.apply(tr)));
    expect(rows(after.doc)).toEqual([
      ["r3c0", "r3c1"],
      ["r0c0r1c0", "r0c1"],
      ["·", "r1c1"],
      ["r2c0", "r2c1"],
    ]);
    // Onto its own span: nothing to do.
    expect(moveTableLine(0, { axis: "row", index: 1 }, 0)(state)).toBe(false);
  });

  test("a column spanned by a merged cell moves with the columns it spans", () => {
    // r0c1 spans columns 1 and 2.
    const state = merged(grid(2, 4), 0, 1, 0, 2);
    let after = state;
    moveTableLine(0, { axis: "column", index: 2 }, 0)(state, (tr) => (after = state.apply(tr)));
    expect(rows(after.doc)).toEqual([
      ["r0c1r0c2", "·", "r0c0", "r0c3"],
      ["r1c1", "r1c2", "r1c0", "r1c3"],
    ]);
    // A column under a cell that spans rows moves in the rows under it too.
    const tall = merged(grid(3, 3), 0, 1, 1, 1);
    moveTableLine(0, { axis: "column", index: 1 }, 2)(tall, (tr) => (after = tall.apply(tr)));
    expect(rows(after.doc)).toEqual([
      ["r0c0", "r0c2", "r0c1r1c1"],
      ["r1c0", "r1c2", "·"],
      ["r2c0", "r2c2", "r2c1"],
    ]);
  });

  test("the moved line is selected, and one undo puts it back", () => {
    const start = merged(grid(3, 3), 0, 0, 0, 1);
    let state = start;
    moveTableLine(0, { axis: "row", index: 0 }, 2)(state, (tr) => (state = state.apply(tr)));
    expect(state.selection).toBeInstanceOf(CellSelection);
    expect((state.selection as CellSelection).isRowSelection()).toBe(true);
    expect(state.doc.firstChild!.lastChild!.textContent).toBe("r0c0r0c1r0c2");
    undo(state, (tr) => (state = state.apply(tr)));
    expect(state.doc.eq(start.doc)).toBe(true);
  });

  test("random merges, then every move: none throws, the dry run agrees, the table stays whole, no cell is lost, and undo puts it back", () => {
    let seed = 3;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return Math.floor((seed / 2 ** 31) * n);
    };
    for (let round = 0; round < 60; round++) {
      let state = EditorState.create({ doc: grid(4, 4), plugins: base.plugins });
      for (let m = 0; m < 2; m++) {
        const [top, left] = [random(4), random(4)];
        const [bottom, right] = [top + random(4 - top), left + random(4 - left)];
        const map = TableMap.get(state.doc.firstChild!);
        state = state.apply(
          state.tr.setSelection(CellSelection.create(state.doc, 1 + map.map[top * map.width + left]!, 1 + map.map[bottom * map.width + right]!)),
        );
        mergeCells(state, (tr) => (state = state.apply(tr)));
      }
      const map = TableMap.get(state.doc.firstChild!);
      for (const axis of ["row", "column"] as const) {
        const count = axis === "row" ? map.height : map.width;
        for (let index = 0; index < count; index++)
          for (let to = 0; to < count; to++) {
            const where = `round ${round}, ${axis} ${index} to ${to}, ${state.doc.firstChild}`;
            const command = moveTableLine(0, { axis, index }, to);
            let moved = state;
            const answer = command(state);
            const ran = command(state, (tr) => (moved = state.apply(tr)));
            expect(ran, where).toBe(answer);
            if (!ran) continue;
            expect(TableMap.get(moved.doc.firstChild!).problems, where).toBeNull();
            expect(cellsOf(moved.doc), where).toEqual(cellsOf(state.doc));
            undo(moved, (tr) => (moved = moved.apply(tr)));
            expect(moved.doc.eq(state.doc), where).toBe(true);
          }
      }
    }
  });

  for (const [axis, from, to] of [
    ["row", 1, 0],
    ["row", 0, 1],
    ["column", 1, 0],
  ] as const) {
    test(`with prosemirror-collab, a peer typing in a line the ${axis} move doesn't take keeps the typing (${from} to ${to})`, () => {
      const {
        peers: [a, b],
        sync,
      } = collabPeers("<table><tr><td>alpha</td><td>beta</td></tr><tr><td>gamma</td><td>delta</td></tr></table><p></p>", { a: extension, b: extension });
      a!.edit((state) => {
        let made: Transaction | undefined;
        moveTableLine(0, { axis, index: from }, to)(state, (tr) => void (made = tr));
        return made!;
      });
      // A cell neither in the moved row nor the moved column.
      const typedIn = axis === "row" ? (from === 1 ? "alpha" : "gamma") : "alpha";
      b!.edit((state) => {
        let at = -1;
        state.doc.descendants((node, pos) => {
          if (node.isTextblock && node.textContent === typedIn) at = pos + 1;
        });
        return state.tr.insertText("TYPED", at);
      });
      sync();
      expect(a!.state.doc.toJSON()).toEqual(b!.state.doc.toJSON());
      expect(a!.state.doc.textContent).toContain(`TYPED${typedIn}`);
    });
  }

  test("a moved table reads back from Markdown as it is", () => {
    const markdown = markdownOf(base);
    const doc = markdown.parse("| h | i |\n| --- | --- |\n| a | b |\n| c | d |\n");
    let state = EditorState.create({ doc, plugins: base.plugins });
    moveTableLine(0, { axis: "row", index: 2 }, 1)(state, (tr) => (state = state.apply(tr)));
    moveTableLine(0, { axis: "column", index: 1 }, 0)(state, (tr) => (state = state.apply(tr)));
    expect(rows(state.doc)).toEqual([
      ["i", "h"],
      ["d", "c"],
      ["b", "a"],
    ]);
    expect(markdown.parse(markdown.serialize(state.doc)).toString()).toBe(state.doc.toString());
  });
});

describe("the line commands", () => {
  test("random merges, then every action on every line: the dry run agrees, the table stays whole, a duplicate goes after the line's merged cells rather than stretching one, and undo puts it back", () => {
    let seed = 5;
    const random = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return Math.floor((seed / 2 ** 31) * n);
    };
    // Each cell's text and span.
    const spans = (doc: Node) => {
      const out: string[] = [];
      doc.firstChild!.descendants((node) => {
        if (node.type.spec.tableRole === "cell") out.push(`${node.textContent} ${node.attrs.rowspan}x${node.attrs.colspan}`);
        return node.type.spec.tableRole !== "cell";
      });
      return out.sort();
    };
    for (let round = 0; round < 60; round++) {
      let state = EditorState.create({ doc: grid(4, 4), plugins: base.plugins });
      for (let m = 0; m < 2; m++) {
        const [top, left] = [random(4), random(4)];
        const [bottom, right] = [top + random(4 - top), left + random(4 - left)];
        const map = TableMap.get(state.doc.firstChild!);
        state = state.apply(
          state.tr.setSelection(CellSelection.create(state.doc, 1 + map.map[top * map.width + left]!, 1 + map.map[bottom * map.width + right]!)),
        );
        mergeCells(state, (tr) => (state = state.apply(tr)));
      }
      const map = TableMap.get(state.doc.firstChild!);
      for (const axis of ["row", "column"] as const)
        for (let index = 0; index < (axis === "row" ? map.height : map.width); index++)
          for (const action of ["before", "after", "duplicate", "clear", "delete"] as const) {
            const where = `round ${round}, ${action} ${axis} ${index}, ${state.doc.firstChild}`;
            const command = lineCommands[action]({ axis, index });
            let after = state;
            const answer = command(state);
            const ran = command(state, (tr) => (after = state.apply(tr)));
            expect(ran, where).toBe(answer);
            if (!ran) continue;
            expect(TableMap.get(after.doc.firstChild!).problems, where).toBeNull();
            if (action === "duplicate") for (const cell of spans(state.doc)) expect(spans(after.doc), where).toContain(cell);
            undo(after, (tr) => (after = after.apply(tr)));
            expect(after.doc.eq(state.doc), where).toBe(true);
          }
    }
  });
});
