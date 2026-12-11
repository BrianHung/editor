import { addEffects, isEditable } from "@editor-components/core";
import { type Command, type EditorState, Selection } from "prosemirror-state";
import { handlersOf } from "./handlers";
import {
  attached,
  attachmentsOf,
  cancelled,
  configured,
  detached,
  editingLast,
  isEmpty,
  key,
  none,
  ready,
  refused,
  sendRefusalOf,
  sending,
  trayFocusRequested,
  ui,
  uploaded,
} from "./state";
import type { Attachment, ComposerConfig } from "./types";

/** 12 random hex characters, from `getRandomValues`, which works on plain-http pages too. */
const randomId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(6)), (byte) => byte.toString(16).padStart(2, "0")).join("");

/**
 * Set what the app shows the box as: whether it edits a message already sent, and its placeholder.
 * Not an edit. `Composer.Root` (`editing`) and `Composer.Content` (`placeholder`) set them from their props.
 */
export const configureComposer =
  (config: ComposerConfig): Command =>
  (state, dispatch) => {
    const value = key.getState(state);
    if (!value) return false;
    const editing = config.editing ?? value.editing;
    const placeholder = config.placeholder === undefined ? value.placeholder : config.placeholder;
    if (editing === value.editing && placeholder === value.placeholder) return false;
    dispatch?.(ui(addEffects(state.tr, configured.of({ editing, placeholder }))));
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

/**
 * Put files in the tray, after those there: each uploads as it goes in, through the app's `upload`.
 * Not an edit. Applies with `defineComposer`'s `attachments`, in a box that can edit.
 */
export const addAttachments =
  (files: Iterable<File>): Command =>
  (state, dispatch) => {
    const value = key.getState(state);
    const list = [...files];
    if (!value?.attachments || !list.length || !isEditable(state)) return false;
    if (dispatch) {
      const added = list.map(
        (file): Attachment => ({
          id: randomId(),
          file,
          preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
          status: "uploading",
          src: null,
        }),
      );
      dispatch(ui(addEffects(state.tr, attached.of(added))));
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
