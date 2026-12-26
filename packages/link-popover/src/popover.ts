import {
  Command,
  StateEffect,
  Facet,
  plugin,
  Prec,
  attrsReader,
  changedMapping,
  effectsIn,
  skipHistory,
  skipsHistory,
  posAtDOMOrNull,
  type Extension,
} from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { link } from "@editor-components/extensions/link";
import { type EditorState, Plugin, PluginKey, type Transaction, NodeSelection } from "prosemirror-state";
import type { Node } from "prosemirror-model";
import type { EditorView } from "prosemirror-view";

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
function previewTargetAt(view: EditorView, element: Element): LinkPreviewTarget | null {
  const found = element.closest("a[href], [data-node=mention]");
  if (!found || !view.dom.contains(found) || found === view.dom) return null;
  const pos = posAtDOMOrNull(view, found, 0);
  if (pos === null) return null;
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

/** What `linkPopoverOf` reads. */
export interface LinkPopoverState {
  /** The link editor is open: someone pressed ⌘K, or chose to edit a link. */
  editing: boolean;
  /** The popover was closed for the link at the cursor, and stays closed until the cursor is in another one. */
  dismissed: boolean;
}

/** Options for `linkPopover`. */
export interface LinkPopoverOptions {
  /**
   * Whether the popover shows the link a cursor rests in, with Copy, Edit and Remove. Default true.
   * False: it opens only to edit (⌘K, or Edit on a link's card), and a link is shown only by the
   * card the pointer opens (`useLinkPreview`).
   */
  atCursor?: boolean | undefined;
}

type Range = { from: number; to: number };
type PluginState = { editing: boolean; dismissed: Range | null; atCursor: boolean };

const key = new PluginKey<PluginState>("link-popover");
/** Open or close the link editor. */
const setEditing = StateEffect.define<boolean>({ name: "setEditing" });
/** The link the popover was closed for, or null. */
const setDismissed = StateEffect.define<Range | null>({ name: "setDismissed" });

/** A transaction of the popover's alone, outside the history. */
const ui = (state: EditorState, ...effects: StateEffect<unknown>[]) => skipHistory(StateEffect.add(state.tr, ...effects));

/** The link popover's state, or null in an editor without `linkPopover`. */
export function linkPopoverOf(state: EditorState): LinkPopoverState | null {
  const value = key.getState(state);
  return value ? { editing: value.editing, dismissed: !!value.dismissed } : null;
}

/** The link the popover is for while it is open: the one being edited, or the one a cursor rests in. */
export function linkPopoverTarget(state: EditorState): Range | null {
  const value = key.getState(state);
  const found = link.at(state);
  if (!value || !found) return null;
  return value.editing || (value.atCursor && state.selection.empty && !value.dismissed) ? { from: found.from, to: found.to } : null;
}

/** Whether the link editor is open: a popover shows a field for the href while it is. */
const isLinkEditorOpen = (state: EditorState): boolean => key.getState(state)?.editing ?? false;

/** A part that edits a link: the popover under the text, or a toolbar that holds the field. */
export type LinkEditorHost = "popover" | "toolbar";

export const linkEditorHost: Facet<LinkEditorHost, LinkEditorHost> = Facet.define({
  name: "linkEditorHost",
  combine: (hosts) => (hosts.includes("toolbar") ? "toolbar" : "popover"),
});

export function linkEditorOf(state: EditorState): LinkEditorHost | null {
  if (!isLinkEditorOpen(state)) return null;
  return state.selection.empty ? "popover" : linkEditorHost.get(state);
}

export const openLinkEditor: Command = (state, dispatch) => {
  // Whether a link can be set here, by a dry run of setting one.
  if (!key.getState(state) || !link.set("#")(state)) return false;
  dispatch?.(ui(state, setEditing.of(true), setDismissed.of(null)));
  return true;
};

/** Close the link editor without changing anything; the link at the cursor shows again in view mode. */
const closeLinkEditor: Command = (state, dispatch) => {
  if (!isLinkEditorOpen(state)) return false;
  dispatch?.(ui(state, setEditing.of(false)));
  return true;
};

/** Close the popover for the link at the cursor, editing or not, until the cursor is in another link. Fails when it isn't open. */
const closeLinkPopover: Command = (state, dispatch) => {
  const value = key.getState(state);
  const found = link.at(state);
  if (!value || !(value.editing || linkPopoverTarget(state))) return false;
  dispatch?.(ui(state, setEditing.of(false), setDismissed.of(found && { from: found.from, to: found.to })));
  return true;
};

/**
 * The link editor's field submitted: link the text to `value`, normalized (`example.com` is
 * `https://example.com`), closing the editor. An empty field takes the link off, or with no link
 * there closes the popover. Fails, changing nothing, when `value` isn't a link (`javascript:`, words),
 * so the field can say so.
 */
const submitLink =
  (value: string): Command =>
  (state, dispatch) => {
    if (!value.trim()) {
      if (link.at(state)) return link.remove(state, dispatch) || closeLinkEditor(state, dispatch);
      return closeLinkPopover(state, dispatch) || true;
    }
    const href = link.normalizeHref(value);
    if (!href) return false;
    return link.set(href)(state, dispatch) || closeLinkEditor(state, dispatch) || true;
  };

function apply(tr: Transaction, value: PluginState, state: EditorState): PluginState {
  let { editing, dismissed } = value;
  // A click, a key or an edit here closes the editor. Another peer's edit maps what is open, and so
  // does one kept out of the undo history (an upload or a looked-up card arriving), which nobody made here just now.
  const edited = tr.docChanged && !skipsHistory(tr);
  if (editing && !isRemoteTransaction(tr, state) && (tr.selectionSet || edited)) editing = false;
  if (dismissed) {
    const mapping = changedMapping(tr);
    const range = { from: mapping.map(dismissed.from, 1), to: mapping.map(dismissed.to, -1) };
    const found = link.at(state);
    // In another link, or none: the next one shows.
    dismissed = found && found.from < Math.max(range.to, range.from + 1) && found.to > range.from ? range : null;
  }
  for (const effect of effectsIn(tr)) {
    if (effect.is(setEditing)) editing = effect.value;
    else if (effect.is(setDismissed)) dismissed = effect.value;
  }
  return editing === value.editing && dismissed === value.dismissed ? value : { ...value, editing, dismissed };
}

const linkPopoverPlugin = (atCursor: boolean) =>
  new Plugin<PluginState>({
    key,
    state: {
      init: () => ({ editing: false, dismissed: null, atCursor }),
      apply: (tr, value, _, state) => apply(tr, value, state),
    },
  });

export const editLink = Command.define({ name: "editLink", keys: ["Mod-k"], prec: Prec.default, fallback: openLinkEditor });

/**
 * The link popover's state: whether the link editor is open (`linkPopover.isEditorOpen`), and whether the
 * popover was closed for the link at the cursor. ⌘K (`linkPopover.edit`) opens the editor for a link or the
 * selected text. Needs `link`. `useLinkPopover` and `useLinkPreview` in `/react` read it:
 * the card the pointer opens never shows over the popover's own link.
 */
export function linkPopover({ atCursor = true }: LinkPopoverOptions = {}): Extension {
  return [plugin.of(linkPopoverPlugin(atCursor)), editLink.keyBinding];
}

/** Close the popover for the link at the cursor, editing or not, until the cursor is in another link. Fails when it isn't open. */
linkPopover.close = closeLinkPopover;

/** Close the link editor without changing anything; the link at the cursor shows again in view mode. */
linkPopover.closeEditor = closeLinkEditor;

/**
 * Apply what the link editor's field holds: an href, normalized, links the text; an empty field takes
 * the link off. Fails, changing nothing, when `value` isn't a link, so the field can say it's invalid.
 */
linkPopover.submit = submitLink;

/** Whether the link editor is open: a popover shows a field for the href while it is. */
linkPopover.isEditorOpen = isLinkEditorOpen;

/**
 * The link or mention an element of the editor draws, or is inside, read from the document through
 * the view; null for anything else.
 */
linkPopover.previewTargetAt = previewTargetAt;

/**
 * Open the link editor for the link at the cursor or the selected text (`linkPopover.openEditor`): ⌘K.
 * Move it with `linkPopover.edit.keys(keys)`, or take it off with `linkPopover.edit.keys([])`.
 */
linkPopover.edit = editLink;

/**
 * Open the link editor (⌘K) for the link around the cursor, or for the selected text. Does nothing
 * with only a cursor outside a link, or where links can't go (code).
 */
linkPopover.openEditor = openLinkEditor;

/** Which part edits the link now (`linkPopover.editorHost`), or null while the link editor is closed. */
linkPopover.editorOf = linkEditorOf;

/**
 * Where the link's field shows for selected text: `"popover"`, under the text (the default), or
 * `"toolbar"`, in place of the selection toolbar's buttons. A toolbar that holds
 * the field adds `linkPopover.editorHost.of("toolbar")` while it is mounted; then the popover steps aside, so
 * one part edits a link at a time. A link the cursor rests in is always the popover's.
 */
linkPopover.editorHost = linkEditorHost;
