import { nodeAttributes } from "@editor-components/core";
import { cn } from "@/lib/utils";

// What the editor's states draw, the same in every look: each look's text (`editor-text.ts`) adds
// these to its own classes, so a look sets only the colors a state is drawn in (`--primary`), and
// none can leave a state undrawn. A state is named by the attribute its plugin sets.

// The cells a cell selection holds (`data-cell-selected`): a ring around the range, drawn on the cells
// along its edges (`data-selection-edge`), over the cell's own border.
const selectedCell = cn(
  "data-cell-selected:after:pointer-events-none data-cell-selected:after:absolute data-cell-selected:after:inset-0",
  "data-cell-selected:after:border-0 data-cell-selected:after:border-solid data-cell-selected:after:border-primary",
  "data-cell-selected:after:content-['']",
  "data-[selection-edge~=top]:after:border-t-2 data-[selection-edge~=bottom]:after:border-b-2",
  "data-[selection-edge~=left]:after:border-l-2 data-[selection-edge~=right]:after:border-r-2",
);

export const editorStates = nodeAttributes.of({
  table_cell: { class: selectedCell },
  table_header: { class: selectedCell },
});
