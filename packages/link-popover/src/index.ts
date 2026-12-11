import {
  addEffects,
  changedMapping,
  defineCommand,
  defineEffect,
  definePlugin,
  type Effect,
  effectsIn,
  isRemoteTransaction,
  Priority,
  union,
} from "@editor-components/core";
import { linkAt, setLink } from "@editor-components/extensions/link";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, NodeSelection, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** What `linkPopoverOf` reads. */
export interface LinkPopoverState {
  /** The link editor is open: someone pressed ⌘K, or chose to edit a link. */
  editing: boolean;
  /** The popover was closed for the link at the cursor, and stays closed until the cursor is in another one. */
  dismissed: boolean;
}

type Range = { from: number; to: number };
type PluginState = { editing: boolean; dismissed: Range | null };

const key = new PluginKey<PluginState>("link-popover");
/** Open or close the link editor. */
const setEditing = defineEffect<boolean>();
/** The link the popover was closed for, or null. */
const setDismissed = defineEffect<Range | null>();

/** A transaction of the popover's alone, outside the history. */
const ui = (state: EditorState, ...effects: Effect<unknown>[]) => addEffects(state.tr, ...effects).setMeta("addToHistory", false);

/** The link popover's state, or null in an editor without `defineLinkPopover`. */
export function linkPopoverOf(state: EditorState): LinkPopoverState | null {
  const value = key.getState(state);
  return value ? { editing: value.editing, dismissed: !!value.dismissed } : null;
}

/** Whether the link editor is open: a popover shows a field for the href while it is. */
export const isLinkEditorOpen = (state: EditorState): boolean => key.getState(state)?.editing ?? false;

/**
 * Open the link editor (⌘K) for the link around the cursor, or for the selected text. Does nothing
 * with only a cursor outside a link, or where links can't go (code).
 */
export const openLinkEditor: Command = (state, dispatch) => {
  // Whether a link can be set here, by a dry run of setting one.
  if (!key.getState(state) || !setLink("#")(state)) return false;
  dispatch?.(ui(state, setEditing.of(true), setDismissed.of(null)));
  return true;
};

/** Close the link editor without changing anything; the link at the cursor shows again in view mode. */
export const closeLinkEditor: Command = (state, dispatch) => {
  if (!isLinkEditorOpen(state)) return false;
  dispatch?.(ui(state, setEditing.of(false)));
  return true;
};

/** Close the popover for the link at the cursor, editing or not, until the cursor is in another link. */
export const closeLinkPopover: Command = (state, dispatch) => {
  const value = key.getState(state);
  if (!value) return false;
  const link = linkAt(state);
  dispatch?.(ui(state, setEditing.of(false), setDismissed.of(link && { from: link.from, to: link.to })));
  return true;
};

function apply(tr: Transaction, value: PluginState, state: EditorState): PluginState {
  let { editing, dismissed } = value;
  // Another peer's edit maps what is open; a click, a key or an edit here closes the editor.
  if (editing && !isRemoteTransaction(tr, state) && (tr.selectionSet || tr.docChanged)) editing = false;
  if (dismissed) {
    const mapping = changedMapping(tr);
    const range = { from: mapping.map(dismissed.from, 1), to: mapping.map(dismissed.to, -1) };
    const link = linkAt(state);
    // In another link, or none: the next one shows.
    dismissed = link && link.from < Math.max(range.to, range.from + 1) && link.to > range.from ? range : null;
  }
  for (const effect of effectsIn(tr)) {
    if (effect.is(setEditing)) editing = effect.value;
    else if (effect.is(setDismissed)) dismissed = effect.value;
  }
  return editing === value.editing && dismissed === value.dismissed ? value : { editing, dismissed };
}

const linkPopoverPlugin = () =>
  new Plugin<PluginState>({
    key,
    state: {
      init: () => ({ editing: false, dismissed: null }),
      apply: (tr, value, _, state) => apply(tr, value, state),
    },
  });

/**
 * Open the link editor for the link at the cursor or the selected text (`openLinkEditor`): ⌘K.
 * Move it with `editLink.bind(keys)`, or take it off with `editLink.bind([])`.
 */
export const editLink = defineCommand({ name: "editLink", keys: ["Mod-k"], priority: Priority.default, fallback: openLinkEditor });

/**
 * The link popover's state: whether the link editor is open (`isLinkEditorOpen`), and whether the
 * popover was closed for the link at the cursor. ⌘K (`editLink`) opens the editor for a link or the
 * selected text. Needs `defineLink`. `useLinkPopover` and `useLinkPreview` in `/react` read it.
 */
export function defineLinkPopover() {
  return union(definePlugin(linkPopoverPlugin()), editLink.keymap);
}

/** A link or a mention that a preview card is for, read from the document. */
export type LinkPreviewTarget =
  | { kind: "link"; href: string; text: string; from: number; to: number }
  | { kind: "mention"; id: string; mentionKind: string; label: string; pos: number };

/** Whether `node` is a mention, of the schema's `mention` type. */
const isMention = (node: Node | null | undefined): boolean => !!node && node.type === node.type.schema.nodes.mention;

/** The preview target at a position: the link a character is in, or a mention node. */
function targetAt(state: EditorState, pos: number): LinkPreviewTarget | null {
  const node = state.doc.nodeAt(pos);
  if (node && isMention(node)) {
    return { kind: "mention", id: node.attrs.id, mentionKind: node.attrs.kind ?? "", label: node.attrs.label ?? "", pos };
  }
  if (!node?.isText) return null;
  const link = linkAt(state, { from: pos, to: Math.min(pos + 1, state.doc.content.size) });
  return link && { kind: "link", href: link.href, text: state.doc.textBetween(link.from, link.to), from: link.from, to: link.to };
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
 * `defineLinkPopover` in the editor, links are left to the link popover, which shows the cursor's
 * link already.
 */
export function previewTargetOf(state: EditorState): LinkPreviewTarget | null {
  const { selection } = state;
  if (selection instanceof NodeSelection) return isMention(selection.node) ? targetAt(state, selection.from) : null;
  if (!selection.empty || key.getState(state)) return null;
  const link = linkAt(state);
  return link && { kind: "link", href: link.href, text: state.doc.textBetween(link.from, link.to), from: link.from, to: link.to };
}
