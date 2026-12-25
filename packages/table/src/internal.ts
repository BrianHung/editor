// What the `/react` entry shares with the root, reached there as `#internal` (package.json `imports`). Not API.
export { tableResizePreviewOf } from "./preview";
export { hasTableHeader } from "./lines";
export { tableLineLanding } from "./move";
export { tablePreviewParts, type TablePreviewParts } from "./preview";
export { tableSettings } from "./table";
export {
  COLUMN_STEP,
  DRAG_SLOP,
  type HoveredTable,
  type Lines,
  lineCell,
  lineIndex,
  measureTable,
  moveTarget,
  dragLineCount,
  reaches,
  ROW_STEP,
  rowsOf,
  same,
  type TableAnchor,
  tableAnchor,
  tableAtPoint,
  tableElement,
  type TableMove,
  tablePos,
  placeHeader,
  stickyHeaderOffset,
  writeColumns,
} from "./dom";
