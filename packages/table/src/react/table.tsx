import type { Extension } from "@editor-components/core";
import { table as baseTable, type TableOptions } from "@editor-components/table";
import { tableViews } from "./view";

/** `table()` from the root entry, drawn with React (`table.views`). */
export function table(options: TableOptions = {}): Extension {
  return [baseTable(options), table.views];
}

/** Tables and their rows drawn by React: each table in its scroll area, with its columns' widths, a header row kept in view, and what a resize previews. */
table.views = tableViews;
