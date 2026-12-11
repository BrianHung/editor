import type { Span } from "@automerge/automerge/slim";
import type { SchemaAdapter } from "@automerge/prosemirror";
// Not exported from the package root (https://github.com/automerge/prosemirror); ^0.2.0 pins the file layout.
import { amSpliceIdxToPmIdx, pmRangeToAmRange } from "@automerge/prosemirror/dist/traversal.js";

/** A position in the editor as an index into the Automerge text, or null where there is none. */
export function textIndexAt(adapter: SchemaAdapter, spans: Span[], pos: number): number | null {
  return pmRangeToAmRange(adapter, spans, { from: pos, to: pos })?.start ?? null;
}

/** An index into the Automerge text as a position in the editor, or null where there is none. */
export function editorPosAt(adapter: SchemaAdapter, spans: Span[], index: number): number | null {
  return amSpliceIdxToPmIdx(adapter, spans, index);
}
