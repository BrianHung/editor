import { Compartment, StateEffect, Facet, mode, skipHistory } from "@editor-components/core";
import { textOf } from "@editor-components/core/serialize";
import type { Node } from "prosemirror-model";
import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";
import type { MediaUploader } from "@editor-components/media";

/* The box's plugin state, the effects that change it, and what reads it. */

/** A message on its way out. */
export interface Sent {
  doc: Node;
  attachments: readonly Attachment[];
}

export interface PluginState {
  /** The message sent, while its `onSend` is unsettled. */
  pending: Sent | null;
  /** The tray, or null with no `attachments` option. */
  attachments: readonly Attachment[] | null;
  /** The messages sent from the box, oldest first, for `recallPrevious` to bring back; not saved edits. */
  history: readonly Node[];
  /** Which of `history` the box shows, unchanged since it was recalled; null for anything else. */
  recalled: number | null;
}

export const key = new PluginKey<PluginState>("composer");

/** The message going out. */
export const sending = StateEffect.define<Sent>({ name: "sending" });
/** Its `onSend` settled; with the message, when it failed and comes back. */
export const settled = StateEffect.define<Sent | null>({ name: "settled" });
/** Leave without saving: an event, which `onCancel` hears. */
export const cancelled = StateEffect.define<null>({ name: "cancelled" });
/** Open the last message sent, to edit: an event, which `onEditLast` hears. */
export const editingLast = StateEffect.define<null>({ name: "editingLast" });
/** Stop the reply coming in: an event, which `onStop` hears. */
export const stopped = StateEffect.define<null>({ name: "stopped" });
/** A send was refused, for this reason: an event, which `onRefused` hears. */
export const refused = StateEffect.define<string>({ name: "refused" });
/** The box shows this message of its history again, or, null, is empty again after the newest. */
export const recalling = StateEffect.define<number | null>({ name: "recalling" });

/**
 * Rules that hold a message back, each giving the reason it can't go or null; the first reason, in
 * priority order, wins: `sendRules.of((state) => (tooLong(state) ? "Too long" : null))`.
 */
export const sendRule = Facet.define<SendRule>({ name: "sendRule" });

const first = <T>(higher: T): T => higher;

/**
 * What the app shows the box as: whether it edits a message already sent, its placeholder, and
 * whether a reply is streaming. Each field is the first (highest) input's that sets it. Give the
 * values to `composer`, or hold them in a compartment of your own to change them while the
 * editor runs: `view.dispatch(StateEffect.add(view.state.tr, settings.reconfigure(composer.settings.of({ streaming: true }))))`,
 * which is not an edit. `Composer.Root` sets them from its props, above both.
 */
export const composerSettings = Facet.define<ComposerSettings, ResolvedComposerSettings>({
  name: "composerSettings",
  // `Composer.Root`'s props, and an app's own compartment, set what `composer`'s options set too: the higher wins.
  combine: (inputs) =>
    Facet.combineConfig(inputs, { editing: false, placeholder: null, streaming: false }, { editing: first, placeholder: first, streaming: first }),
});

/** The settings `Composer.Root` swaps in from its props, ahead of `composer`'s own. */
export const rootSettings = Compartment.define("composer-root");

/** What the box is shown as in `state`. */
export const configOf = (state: EditorState): ResolvedComposerSettings => composerSettings.get(state);

/**
 * The tray was asked to take focus (`composer.focusAttachments`, ← or ↑ from the start of the text): an event,
 * not state. `Composer.Attachments` hears it and focuses its last file; a tray of your own listens
 * with `useEffectListener(composer.attachmentsFocusRequested, …)`.
 */
export const trayFocusRequested = StateEffect.define<null>({ name: "attachmentsFocusRequested" });
/** A file going into the tray: with its text when it is text pasted. */
export interface Attaching {
  file: File;
  text?: string | undefined;
}
/** Files into the tray, each with its new id. The files go to the view; the state keeps what describes them. */
export const attached = StateEffect.define<readonly (Attaching & { id: string })[]>({ name: "attached" });
/** A file out of it. */
export const detached = StateEffect.define<string>({ name: "detached" });
/** An upload's news: that it is in (with its `src`), that it failed, or that it starts again. */
export const uploaded = StateEffect.define<{ id: string } & Partial<Pick<Attachment, "status" | "src">>>({ name: "uploaded" });

/** A transaction that only changes the box's own state: not an edit, so not an undo step. */
export const ui = (tr: Transaction) => skipHistory(tr);

export const none: readonly Attachment[] = [];

/** The composer's state, or null in an editor without `composer`. */
export function composerOf(state: EditorState): ComposerState | null {
  const value = key.getState(state);
  if (!value) return null;
  const { pending, attachments } = value;
  return { sending: !!pending, attachments: attachments ?? none, ...configOf(state) };
}

/** Whether the box takes files: `composer`'s `attachments`. */
export const takesFiles = (state: EditorState): boolean => !!key.getState(state)?.attachments;

export const attachmentsOf = (state: EditorState): readonly Attachment[] => key.getState(state)?.attachments ?? none;

/** A message's text: a mention as its text, blocks and line breaks as newlines, trimmed. */
export const messageText = (doc: Node): string => textOf(doc, "\n").trim();

/** Whether there is nothing to send: no text (a mention counts) and no files attached. */
export function isComposerEmpty(state: EditorState): boolean {
  return !messageText(state.doc) && !attachmentsOf(state).length;
}

/** Whether a message was sent and its `onSend` hasn't settled. */
export const isSending = (state: EditorState): boolean => !!key.getState(state)?.pending;

/** Whether a message would go but for the rules: there is something to send, every file is in, nothing is pending or streaming, and the editor can edit. */
export function ready(state: EditorState): boolean {
  const value = key.getState(state);
  return (
    !!value &&
    !value.pending &&
    !configOf(state).streaming &&
    !isComposerEmpty(state) &&
    mode.isEditable(state) &&
    (value.attachments ?? none).every((a) => a.status === "done")
  );
}

/**
 * Why the message can't go, from the first of the `composer.sendRule` that says, or null. Null too while
 * there is nothing to send: a rule is asked only about a message that would otherwise go.
 */
export const sendRefusalOf = (state: EditorState): string | null => (ready(state) ? refusalOf(state) : null);

/** What the first of the `composer.sendRule` that says gives, or null. */
export function refusalOf(state: EditorState): string | null {
  for (const rule of sendRule.get(state)) {
    const reason = rule(state);
    if (reason) return reason;
  }
  return null;
}

/* The box's public types: what it holds, what it gives the app, and what the app gives it. */

/**
 * A file going out with the message: in the box's tray, not in its text. It is the box's state, so
 * it is never an edit, and other peers of a shared draft don't see it. The state holds only what
 * describes the file; the `File` and its preview are the view's (`composer.attachmentFilesOf`).
 */
export interface Attachment {
  /** Its own for as long as it is in the tray: a key, and what `composer.removeAttachment` and `composer.retryAttachment` take. */
  id: string;
  /** The file's name, size in bytes and MIME type. */
  name: string;
  size: number;
  type: string;
  /**
   * `uploading` while the upload runs, `failed` when it rejected, `done` once in (at once, with no
   * `upload`). How far an upload has got is not here: it changes too often to be state
   * (`composer.uploadProgressOf`).
   */
  status: "uploading" | "failed" | "done";
  /** Where the upload put the file; null with no `upload`, for the app to send the file itself. */
  src: string | null;
  /** Text the person pasted, which went in as a file (`pasteAsAttachment`, `attachText`): a chip shows its first line, and can put it back as text. */
  pasted: boolean;
}

/** An attachment's file, as the view holds it. */
export interface AttachmentFile {
  file: File;
  /** An object URL of an image, for its thumbnail; null for other files. The app's once sent. */
  preview: string | null;
  /** A text file's text: pasted text's at once, a `text/*` file's once it is read; null for other files, and text files over 1 MB. */
  text: string | null;
}

/** A file that went out with a message: what the tray said of it, and the file. */
export interface SentAttachment extends Attachment, AttachmentFile {}

/**
 * The tray's files, by attachment id: beside the view, never in its state, as a `File` and an object
 * URL are not data. Subscribe to it to draw a thumbnail as its file arrives.
 */
export interface AttachmentFiles {
  get(id: string): AttachmentFile | null;
  /** Calls `listener` whenever a file comes or goes; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

/**
 * How far each upload in the tray has got, 0 to 1, or null until it says. Transient, like presence:
 * not in the editor's state, so a tick never makes a transaction or redraws the editor. Subscribe to
 * it (`useSyncExternalStore(progress.subscribe, () => progress.get(id))`) to draw a bar.
 */
export interface UploadProgress {
  get(id: string): number | null;
  /** Calls `listener` whenever any upload's progress changes; returns the unsubscribe. */
  subscribe(listener: () => void): () => void;
}

/** What `onSend` is given. */
export interface SentMessage {
  /**
   * The message as written, marks, mentions and blocks and all: show it with `Message.Root`'s
   * `content`, and keep it as `doc.toJSON()`, which `content` takes too. Its text alone, for a
   * notification or a search, is `composer.messageText(doc)`.
   */
  doc: Node;
  /** The files in the tray, each uploaded. */
  attachments: readonly SentAttachment[];
}

/**
 * Options for `composer`: what the box can do, and how it is shown to start with (`ComposerSettings`).
 * What it calls is `composer.connect`'s.
 */
export interface ComposerOptions extends ComposerSettings {
  /**
   * A tray of files that go with the message: files pasted or dropped go to it, and
   * `composer.addAttachments(files)` adds them. The message can be sent with no text once each has uploaded.
   */
  attachments?: boolean | undefined;
  /**
   * Mark the empty box's block with the placeholder, as `data-placeholder`, for CSS to draw. On by
   * default; off, the placeholder is only the text's `aria-placeholder` (and `Composer.Content`'s
   * name), for a box that draws its own (`[data-slot=composer][data-empty]`).
   */
  markEmptyBlock?: boolean | undefined;
}

/**
 * What the box calls, given by the app that shows it: `Composer.Root`'s props in React, or
 * `composer.connect(view, handlers)` without. Each is read when it is needed, so a handler can change
 * while the box runs.
 */
export interface ComposerHandlers {
  /**
   * Called with the message. Return a promise to hold the box pending until it settles: send is off
   * while it is. A message that fails comes back into the box if the box is empty again (no text, no files) and it wasn't an edit.
   */
  onSend?: ((message: SentMessage) => unknown) | undefined;
  /**
   * Called with what `onSend` threw or rejected with, and the message, which comes back into the box
   * as `onSend` says. Say so here (a toast). Without it, the error is logged in development.
   */
  onSendError?: ((error: unknown, message: SentMessage) => void) | undefined;
  /**
   * Called with the reason when a send is refused (`composer.sendRule`): the send key, the Send button or
   * `send()` was pressed with a message a rule holds back. Say why here (a toast); the rule itself
   * only answers.
   */
  onRefused?: ((reason: string) => void) | undefined;
  /** Called by `composer.cancelEdit`, which Escape runs while editing: leave without saving. */
  onCancel?: (() => void) | undefined;
  /**
   * Called by `composer.editLast`, which ↑ runs in an empty box with `editLastOnArrowUp()`: open your
   * last message to edit. Without it, ↑ moves the caret as ever.
   */
  onEditLast?: (() => void) | undefined;
  /** Called by `composer.stopReply`, the Stop button's, while a reply streams: stop it. */
  onStop?: (() => void) | undefined;
  /** Takes the files pasted or dropped in the box, for an app that keeps files itself. Without it, they go to the tray, or to the editor. */
  onFiles?: ((files: File[]) => void) | undefined;
  /**
   * Uploads each file put in the tray, as `mediaUpload`'s does a media block's: it calls
   * `onProgress`, stops when `signal` aborts (the file was removed, or the box closed), and gives back
   * where the file went. Without it, a file is ready as soon as it is attached.
   */
  upload?: MediaUploader | undefined;
}

/** What `composerOf` reads. */
export interface ComposerState {
  /** Sent, and its `onSend` hasn't settled. */
  sending: boolean;
  /** The files in the tray, in the order they were added. */
  attachments: readonly Attachment[];
  /** Editing a message already sent (`composer.settings`'s `editing`). */
  editing: boolean;
  /** Shown while the box is empty (`composer.settings`'s `placeholder`). */
  placeholder: string | null;
  /** A reply is coming in (`composer.settings`'s `streaming`): nothing sends, and `composer.stopReply` applies. */
  streaming: boolean;
}

/** What the app shows the box as, which can change while it runs: `composer.settings`'s input. */
export interface ComposerSettings {
  /**
   * Editing a message already sent: sending saves it, and the text stays while the save lands, for
   * the app to close the box; Escape cancels.
   */
  editing?: boolean | undefined;
  /**
   * Shown while the box is empty: its `aria-placeholder`, and `data-placeholder` on its block unless
   * `composer({ markEmptyBlock: false })`; null shows none.
   */
  placeholder?: string | null | undefined;
  /** A reply to the conversation is coming in: nothing sends until it ends, and `composer.stopReply` calls `onStop`. */
  streaming?: boolean | undefined;
}

/** What the box is shown as: each of `ComposerSettings` set, from the inputs or the defaults. */
export interface ResolvedComposerSettings {
  editing: boolean;
  placeholder: string | null;
  streaming: boolean;
}

/** A rule in `composer.sendRule`: why the message can't go, or null. */
export type SendRule = (state: EditorState) => string | null;
