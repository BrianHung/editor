import type { Span } from "@automerge/automerge/slim";
import type { SchemaAdapter } from "@automerge/prosemirror";
// @automerge/prosemirror maps positions between the editor and the text in its traversal module,
// which its root entry doesn't export (it exports only `pmDocFromSpans` and `pmNodeToSpans` from
// there). This is the one place that reaches into the package's files: if it moves them, only this
// module changes, and the peer range (^0.2.0, so 0.2.x) keeps an untested release out. Once the
// package exports these two (https://github.com/automerge/prosemirror), import them from its root.
import { amSpliceIdxToPmIdx, pmRangeToAmRange } from "@automerge/prosemirror/dist/traversal.js";

/** A position in the editor as an index into the Automerge text, or null where there is none. */
export function textIndexAt(adapter: SchemaAdapter, spans: Span[], pos: number): number | null {
  return pmRangeToAmRange(adapter, spans, { from: pos, to: pos })?.start ?? null;
}

/** An index into the Automerge text as a position in the editor, or null where there is none. */
export function editorPosAt(adapter: SchemaAdapter, spans: Span[], index: number): number | null {
  return amSpliceIdxToPmIdx(adapter, spans, index);
}
