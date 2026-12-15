import { Plugin } from "prosemirror-state";
import { CellSelection, TableMap } from "prosemirror-tables";
import { Decoration, DecorationSet } from "prosemirror-view";

/**
 * A cell selection's outline: each cell on an edge of the selected range says which, in
 * `data-selection-edge` ("top left"), so a look can draw a ring around the range, as Notion's does,
 * where prosemirror-tables' `.selectedCell` marks every cell alike.
 */
export const selectionEdges = new Plugin({
  props: {
    decorations({ doc, selection }) {
      if (!(selection instanceof CellSelection)) return null;
      const table = selection.$anchorCell.node(-1);
      const start = selection.$anchorCell.start(-1);
      const map = TableMap.get(table);
      const range = map.rectBetween(selection.$anchorCell.pos - start, selection.$headCell.pos - start);
      const decorations: Decoration[] = [];
      for (const pos of map.cellsInRect(range)) {
        const cell = map.findCell(pos);
        const edges = [
          cell.top === range.top && "top",
          cell.bottom === range.bottom && "bottom",
          cell.left === range.left && "left",
          cell.right === range.right && "right",
        ].filter(Boolean);
        const node = table.nodeAt(pos);
        if (edges.length && node) decorations.push(Decoration.node(start + pos, start + pos + node.nodeSize, { "data-selection-edge": edges.join(" ") }));
      }
      return DecorationSet.create(doc, decorations);
    },
  },
});
