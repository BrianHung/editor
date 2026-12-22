import { attrsReader } from "@editor-components/core";
import { link } from "@editor-components/extensions/link";
import type { Node } from "prosemirror-model";
import { type EditorState, NodeSelection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { linkPopoverOf } from "./popover";

/** A link or a mention that a preview card is for, read from the document. */
export type LinkPreviewTarget =
  | { kind: "link"; href: string; text: string; from: number; to: number }
  | { kind: "mention"; id: string; mentionKind: string; label: string; pos: number };

/** Whether `node` is a mention, of the schema's `mention` type. */
const isMention = (node: Node | null | undefined): boolean => !!node && node.type === node.type.schema.nodes.mention;

/** The attributes of a mention a card reads, as @editor-components/mentions declares them, read without depending on it. */
const mentionAttrsOf = attrsReader({
  id: { validate: "string" },
  kind: { default: "person", validate: "string" },
  label: { default: "", validate: "string" },
  url: { default: null, validate: "string|null" },
});

/** The preview target at a position: the link a character is in, or a mention node. */
function targetAt(state: EditorState, pos: number): LinkPreviewTarget | null {
  const node = state.doc.nodeAt(pos);
  if (node && isMention(node)) {
    // An untitled link mention is named by its address, as its chip is.
    const { id, kind, label, url } = mentionAttrsOf(node);
    return { kind: "mention", id, mentionKind: kind, label: label || url || "", pos };
  }
  if (!node?.isText) return null;
  const found = link.at(state, { from: pos, to: Math.min(pos + 1, state.doc.content.size) });
  return found && { kind: "link", href: found.href, text: state.doc.textBetween(found.from, found.to), from: found.from, to: found.to };
}

/**
 * The link or mention an element of the editor draws, or is inside, read from the document through
 * the view; null for anything else.
 */
export function previewTargetAt(view: EditorView, element: Element): LinkPreviewTarget | null {
  const found = element.closest("a[href], [data-node=mention]");
  if (!found || !view.dom.contains(found) || found === view.dom) return null;
  let pos: number;
  try {
    pos = view.posAtDOM(found, 0);
  } catch {
    return null;
  }
  if (found.getAttribute("data-node") !== "mention") return targetAt(view.state, pos);
  // The view reads an inline atom's element as the position before it or after it; the mention is
  // the node there whose element holds `found`.
  const before = view.state.doc.resolve(pos).nodeBefore;
  for (const at of [pos, before ? pos - before.nodeSize : -1])
    if (at >= 0 && isMention(view.state.doc.nodeAt(at)) && view.nodeDOM(at)?.contains(found)) return targetAt(view.state, at);
  return null;
}

/**
 * The link or mention the selection is on: a selected mention, or the cursor in a link. With
 * `linkPopover` in the editor, links are left to the link popover, which shows the cursor's
 * link already.
 */
export function previewTargetOf(state: EditorState): LinkPreviewTarget | null {
  const { selection } = state;
  if (selection instanceof NodeSelection) return isMention(selection.node) ? targetAt(state, selection.from) : null;
  if (!selection.empty || linkPopoverOf(state)) return null;
  const found = link.at(state);
  return found && { kind: "link", href: found.href, text: state.doc.textBetween(found.from, found.to), from: found.from, to: found.to };
}
