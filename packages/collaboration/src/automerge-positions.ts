import type { Span } from "@automerge/automerge/slim";
import { pmDocFromSpans, pmNodeToSpans, type SchemaAdapter } from "@automerge/prosemirror";
import type { Node } from "prosemirror-model";
import { Selection } from "prosemirror-state";

// @automerge/prosemirror 0.2 maps positions with traversal helpers it doesn't export. These give
// the same answers from its public conversions, since the spans before an index convert to the
// document before the matching position.

/** A position in the editor as an index into the Automerge text; `doc` is what `spans` make, when already made. */
export function textIndexAt(adapter: SchemaAdapter, spans: Span[], pos: number, doc: Node = pmDocFromSpans(adapter, spans)): number {
  const before = pmNodeToSpans(adapter, doc.cut(0, pos));
  // Text ahead of the first block marker renders as a paragraph, which converts back with a marker.
  const implicit = spans[0]?.type === "text" && before[0]?.type === "block";
  return lengthOf(before) - (implicit ? 1 : 0);
}

/** An index into the Automerge text as a position in the editor, where text typed there would go. */
export function editorPosAt(adapter: SchemaAdapter, spans: Span[], index: number): number {
  // Index 0 is ahead of a leading block marker, which has nowhere to type until its block opens.
  const end = Math.max(index, spans[0]?.type === "block" ? 1 : 0);
  return Selection.atEnd(pmDocFromSpans(adapter, spansBefore(spans, end))).head;
}

function spansBefore(spans: Span[], index: number): Span[] {
  const before: Span[] = [];
  let at = 0;
  for (const span of spans) {
    if (at >= index) break;
    if (span.type === "text") {
      before.push(at + span.value.length <= index ? span : { ...span, value: span.value.slice(0, index - at) });
      at += span.value.length;
    } else {
      before.push(span);
      at += 1;
    }
  }
  return before;
}

function lengthOf(spans: Span[]): number {
  return spans.reduce((n, span) => n + (span.type === "text" ? span.value.length : 1), 0);
}
