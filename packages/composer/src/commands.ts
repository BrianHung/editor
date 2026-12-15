import { addEffects, isEditable, randomId, textLines } from "@editor-components/core";
import { type Command, type EditorState, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { handlersOf } from "./handlers";
import { attachmentFilesOf } from "./view";
import {
  type Attaching,
  attached,
  attachmentsOf,
  cancelled,
  configured,
  detached,
  editingLast,
  stopped,
  isEmpty,
  key,
  none,
  ready,
  recalling,
  refused,
  sendRefusalOf,
  sending,
  trayFocusRequested,
  ui,
  uploaded,
} from "./state";
import type { ComposerConfig } from "./types";

/**
 * Set what the app shows the box as: whether it edits a message already sent, its placeholder, and
 * whether a reply is streaming. Not an edit. `Composer.Root` sets them from its props.
 */
export const configureComposer =
  (config: ComposerConfig): Command =>
  (state, dispatch) => {
    const value = key.getState(state);
    if (!value) return false;
    const editing = config.editing ?? value.editing;
    const placeholder = config.placeholder === undefined ? value.placeholder : config.placeholder;
    const streaming = config.streaming ?? value.streaming;
    if (editing === value.editing && placeholder === value.placeholder && streaming === value.streaming) return false;
    dispatch?.(ui(addEffects(state.tr, configured.of({ editing, placeholder, streaming }))));
    return true;
  };

/**
 * Whether the message can go now: there is something to send, every file has uploaded, nothing is
 * pending, the editor can edit, and no `refuseSend` rule holds it back. What a Send button's
 * `disabled` reads; `sendMessage` sends.
 */
export const canSend = (state: EditorState): boolean => !!key.getState(state) && ready(state) && sendRefusalOf(state) === null;

/**
 * Send the message: `onSend` gets it, and the box and its tray empty (or, editing, keep it until the
 * save lands). Applies when there is something to send, every file has uploaded, nothing is pending,
 * the editor can edit, and no `refuseSend` rule holds it back.
 */
export const send: Command = (state, dispatch) => {
  const value = key.getState(state);
  if (!value || !canSend(state)) return false;
  if (dispatch) {
    const tr = addEffects(state.tr, sending.of({ doc: state.doc, attachments: value.attachments ?? none }));
    // Undo brings a sent message back, as it would any deleted text.
    dispatch(value.editing ? ui(tr) : tr.delete(0, state.doc.content.size));
  }
  return true;
};

/** Refuse the send: `onRefused` hears why. Applies when a rule holds back a message that would otherwise go. */
export const refuse: Command = (state, dispatch) => {
  const reason = sendRefusalOf(state);
  if (reason === null) return false;
  dispatch?.(ui(addEffects(state.tr, refused.of(reason))));
  return true;
};

/** Stop the reply coming in: `onStop`. Applies only while one streams (`configureComposer({ streaming })`). */
export const stopReply: Command = (state, dispatch) => {
  if (!key.getState(state)?.streaming) return false;
  dispatch?.(ui(addEffects(state.tr, stopped.of(null))));
  return true;
};

/** Leave the edit without saving: `onCancel`. Applies only while editing. */
export const cancel: Command = (state, dispatch) => {
  if (!key.getState(state)?.editing) return false;
  dispatch?.(ui(addEffects(state.tr, cancelled.of(null))));
  return true;
};

/** Open your last message to edit: `onEditLast`. Applies in an empty box, not itself editing, whose app has an `onEditLast`. */
export const editLast: Command = (state, dispatch, view) => {
  const value = key.getState(state);
  if (!value || !handlersOf(view).onEditLast || value.editing || value.pending || !isEmpty(state)) return false;
  dispatch?.(ui(addEffects(state.tr, editingLast.of(null))));
  return true;
};

const attach =
  (files: readonly Attaching[]): Command =>
  (state, dispatch) => {
    if (!key.getState(state)?.attachments || !files.length || !isEditable(state)) return false;
    dispatch?.(ui(addEffects(state.tr, attached.of(files.map((file) => ({ id: randomId(), ...file }))))));
    return true;
  };

/** Show message `index` of the box's history, or with null nothing, the caret at the end: a recall. */
const recall =
  (index: number | null): Command =>
  (state, dispatch) => {
    const sent = index === null ? null : key.getState(state)?.history[index];
    if (dispatch) {
      const tr = sent ? state.tr.replaceWith(0, state.doc.content.size, sent.content) : state.tr.delete(0, state.doc.content.size);
      dispatch(addEffects(tr.setSelection(Selection.atEnd(tr.doc)), recalling.of(index)).scrollIntoView());
    }
    return true;
  };

/** Whether the caret is on the text's first line (`"up"`) or its last (`"down"`), where an arrow would leave it. */
function atEdge(state: EditorState, view: EditorView | undefined, dir: "up" | "down"): boolean {
  const { $head, empty } = state.selection;
  const edge = dir === "up" ? Selection.atStart(state.doc) : Selection.atEnd(state.doc);
  return empty && edge.$head.parent === $head.parent && (!view || view.endOfTextblock(dir));
}

/** Where the box's history can be recalled: a box that isn't editing, pending, or holding files. */
function recallable(state: EditorState) {
  const value = key.getState(state);
  return value && !value.editing && !value.pending && !attachmentsOf(state).length && isEditable(state) ? value : null;
}

/**
 * Bring back the message sent before the one the box shows: from an empty box, the last one sent;
 * from a message recalled and unchanged, on its first line, the one before it.
 */
export const recallPrevious: Command = (state, dispatch, view) => {
  const value = recallable(state);
  if (!value) return false;
  const at = value.recalled ?? (isEmpty(state) ? value.history.length : 0);
  if (at === 0 || (value.recalled !== null && !atEdge(state, view, "up"))) return false;
  return recall(at - 1)(state, dispatch);
};

/** From a message recalled and unchanged, on its last line, the one sent after it, or after the newest an empty box. */
export const recallNext: Command = (state, dispatch, view) => {
  const value = recallable(state);
  if (value?.recalled == null || !atEdge(state, view, "down")) return false;
  return recall(value.recalled + 1 < value.history.length ? value.recalled + 1 : null)(state, dispatch);
};

/**
 * Put files in the tray, after those there: each uploads as it goes in, through the app's `upload`.
 * Not an edit. Applies with `defineComposer`'s `attachments`, in a box that can edit.
 */
export const addAttachments = (files: Iterable<File>): Command => attach([...files].map((file) => ({ file })));

/** The file pasted text goes in as, made in the editor's window. */
export const pastedFile = (text: string, view: EditorView): File | null => {
  const win = view.dom.ownerDocument.defaultView;
  return win && new win.File([text], "Pasted text.txt", { type: "text/plain" });
};

/** Put text in the tray as a file, `Pasted text.txt`, as `definePasteAsAttachment` does a long paste. Needs the view. */
export const attachText =
  (text: string): Command =>
  (state, dispatch, view) => {
    const file = view && pastedFile(text, view);
    return !!file && attach([{ file, text }])(state, dispatch);
  };

/**
 * Put a text file from the tray back into the box as text, a paragraph a line (in code, its lines),
 * over the selection, and take it out of the tray: a pasted text's Edit. Applies to a file whose
 * text is read. Like the paste that put it in the tray, the move is not undone: undo can't bring
 * the file back.
 */
export const attachmentToText =
  (id: string): Command =>
  (state, dispatch, view) => {
    const text = view && attachmentsOf(state).some((a) => a.id === id) ? attachmentFilesOf(view)?.get(id)?.text : null;
    if (text == null || !state.schema.nodes.paragraph || !isEditable(state)) return false;
    if (dispatch) {
      const put = state.selection.$from.parent.type.spec.code
        ? state.tr.insertText(text.replace(/\r\n?/g, "\n"))
        : state.tr.replaceSelection(textLines(state.schema, text));
      const tr = addEffects(put, detached.of(id)).setMeta("addToHistory", false);
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Take a file out of the tray, stopping its upload. */
export const removeAttachment =
  (id: string): Command =>
  (state, dispatch) => {
    if (!attachmentsOf(state).some((a) => a.id === id)) return false;
    dispatch?.(ui(addEffects(state.tr, detached.of(id))));
    return true;
  };

/** Upload again a file whose upload failed. */
export const retryAttachment =
  (id: string): Command =>
  (state, dispatch) => {
    if (!attachmentsOf(state).some((a) => a.id === id && a.status === "failed")) return false;
    dispatch?.(ui(addEffects(state.tr, uploaded.of({ id, status: "uploading" }))));
    return true;
  };

/** The caret at the very start of the text, with files in the tray: an arrow back from there goes into it. */
export const intoTray: Command = (state, dispatch) => {
  const { selection, doc } = state;
  if (!attachmentsOf(state).length || !selection.empty || selection.from !== Selection.atStart(doc).from) return false;
  dispatch?.(ui(addEffects(state.tr, trayFocusRequested.of(null))));
  return true;
};
