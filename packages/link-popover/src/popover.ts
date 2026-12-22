import { Command, Effect, Facet, facetValue, plugins, Prec, union } from "@editor-components/core";
import { isRemoteTransaction } from "@editor-components/core/binding";
import { changedMapping, effectsIn, skipHistory, skipsHistory } from "@editor-components/core/internal";

import { linkAt, link } from "@editor-components/extensions/link";
import { type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import { previewTargetAt } from "./preview";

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
const setEditing = Effect.define<boolean>({ name: "setEditing" });
/** The link the popover was closed for, or null. */
const setDismissed = Effect.define<Range | null>({ name: "setDismissed" });

/** A transaction of the popover's alone, outside the history. */
const ui = (state: EditorState, ...effects: Effect<unknown>[]) => skipHistory(Effect.add(state.tr, ...effects));

/** The link popover's state, or null in an editor without `linkPopover`. */
export function linkPopoverOf(state: EditorState): LinkPopoverState | null {
  const value = key.getState(state);
  return value ? { editing: value.editing, dismissed: !!value.dismissed } : null;
}

/** The link the popover is for while it is open: the one being edited, or the one a cursor rests in. */
export function linkPopoverTarget(state: EditorState): Range | null {
  const value = key.getState(state);
  const link = linkAt(state);
  if (!value || !link) return null;
  return value.editing || (value.atCursor && state.selection.empty && !value.dismissed) ? { from: link.from, to: link.to } : null;
}

/** Whether the link editor is open: a popover shows a field for the href while it is. */
const isLinkEditorOpen = (state: EditorState): boolean => key.getState(state)?.editing ?? false;

/** A part that edits a link: the popover under the text, or a toolbar that holds the field. */
export type LinkEditorHost = "popover" | "toolbar";

/**
 * Where the link's field shows for selected text: `"popover"`, under the text (the default), or
 * `"toolbar"`, in place of the selection toolbar's buttons, as Linear's does. A toolbar that holds
 * the field adds `linkEditorHost.of("toolbar")` while it is mounted; then the popover steps aside, so
 * one part edits a link at a time. A link the cursor rests in is always the popover's.
 */
export const linkEditorHost: Facet<LinkEditorHost, LinkEditorHost> = Facet.define({
  name: "linkEditorHost",
  combine: (hosts) => (hosts.includes("toolbar") ? "toolbar" : "popover"),
});

/** Which part edits the link now (`linkEditorHost`), or null while the link editor is closed. */
export function linkEditorOf(state: EditorState): LinkEditorHost | null {
  if (!isLinkEditorOpen(state)) return null;
  return state.selection.empty ? "popover" : facetValue(state, linkEditorHost);
}

/**
 * Open the link editor (⌘K) for the link around the cursor, or for the selected text. Does nothing
 * with only a cursor outside a link, or where links can't go (code).
 */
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
  const link = linkAt(state);
  if (!value || !(value.editing || linkPopoverTarget(state))) return false;
  dispatch?.(ui(state, setEditing.of(false), setDismissed.of(link && { from: link.from, to: link.to })));
  return true;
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
    const link = linkAt(state);
    // In another link, or none: the next one shows.
    dismissed = link && link.from < Math.max(range.to, range.from + 1) && link.to > range.from ? range : null;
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

/**
 * Open the link editor for the link at the cursor or the selected text (`openLinkEditor`): ⌘K.
 * Move it with `editLink.keys(keys)`, or take it off with `editLink.keys([])`.
 */
export const editLink = Command.define({ name: "editLink", keys: ["Mod-k"], prec: Prec.default, fallback: openLinkEditor });

/**
 * The link popover's state: whether the link editor is open (`linkPopover.isEditorOpen`), and whether the
 * popover was closed for the link at the cursor. ⌘K (`editLink`) opens the editor for a link or the
 * selected text. Needs `link`. `useLinkPopover` and `useLinkPreview` in `/react` read it:
 * the card the pointer opens never shows over the popover's own link.
 */
export function linkPopover({ atCursor = true }: LinkPopoverOptions = {}) {
  return union(plugins.of(linkPopoverPlugin(atCursor)), editLink.keymap);
}

/** Close the popover for the link at the cursor, editing or not, until the cursor is in another link. Fails when it isn't open. */
linkPopover.close = closeLinkPopover;

/** Close the link editor without changing anything; the link at the cursor shows again in view mode. */
linkPopover.closeEditor = closeLinkEditor;

/** Whether the link editor is open: a popover shows a field for the href while it is. */
linkPopover.isEditorOpen = isLinkEditorOpen;

/**
 * The link or mention an element of the editor draws, or is inside, read from the document through
 * the view; null for anything else.
 */
linkPopover.previewTargetAt = previewTargetAt;
