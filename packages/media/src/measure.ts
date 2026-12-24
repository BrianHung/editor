import { mode, transactionListener, changedRanges } from "@editor-components/core";
import type { EditorView } from "prosemirror-view";
import { mediaAttrsOf, optionalTextAttr, mediaSpec, textAttr } from "./schema";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { blocksIn } from "./upload-state";
import { mediaViews } from "./media-view";
import { setAttrs, sizeAttrs } from "./uploads";

// A source that came in without its shape, measured once, by the peer that put it in.

/**
 * A source put in here (a link, pasted HTML) without its shape is measured, here only: an event
 * each transaction that brings one in starts, not a queue in the plugin's state.
 */
export const measureMedia = transactionListener.of(({ transactions, state, view }) => {
  const ranges = changedRanges(transactions, (tr) => !isRemoteTransaction(tr, state));
  const media = mediaViews.get(view);
  if (!ranges.length || !media) return;
  const { measuring, measures } = media;
  blocksIn(state, ranges, (node, _pos, spec) => {
    const src = textAttr(node, spec.source ?? "src");
    if (!spec.measure || mediaAttrsOf(node).aspectRatio !== null || optionalTextAttr(node, "upload") || !src || measuring.has(src)) return;
    measuring.add(src);
    spec.measure(src, { ownerDocument: view.dom.ownerDocument, signal: measures.signal }).then(
      (size) => {
        if (!size || view.isDestroyed) return;
        measuring.delete(src);
        applySize(view, src, size);
      },
      // A source that can't be measured keeps the box it has until it loads.
      () => {},
    );
  });
});

/** Give each block of `src` that has no shape the one it loaded at, outside the history. */
function applySize(view: EditorView, src: string, size: { width: number; height: number }) {
  const tr = view.state.tr;
  view.state.doc.descendants((node, pos) => {
    const spec = mediaSpec(view.state, node.type.name);
    if (spec && textAttr(node, spec.source ?? "src") === src && mediaAttrsOf(node).aspectRatio === null) setAttrs(tr, pos, sizeAttrs(node, size, spec));
    return node.isBlock && !node.isTextblock;
  });
  if (tr.docChanged) view.dispatch(mode.markBookkeeping(tr));
}
