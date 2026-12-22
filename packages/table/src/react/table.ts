import { union } from "@editor-components/core";
import { table as baseTable, type TableOptions } from "@editor-components/table";
import { previewViews } from "./preview";

/** `table()` from the root entry, drawn with React (`table.views`). */
export function table(options: TableOptions = {}) {
  return union(baseTable(options), table.views);
}

/** A table's resize preview (`table.previewResize`) drawn by React. `useTableControls` adds it too. */
table.views = previewViews;
