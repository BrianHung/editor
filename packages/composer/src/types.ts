import type { MediaUpload } from "@editor-components/media";
import type { EditorState } from "prosemirror-state";
import type { Node } from "prosemirror-model";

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
  /** The text: a mention as its text, blocks and line breaks as newlines, trimmed. */
  text: string;
  /** The document, for showing the message with its marks and mentions. */
  doc: Node;
  /** The files in the tray, each uploaded. */
  attachments: readonly SentAttachment[];
}

/**
 * Options for `composer`: what the box can do, and how it is shown to start with (`ComposerConfig`).
 * What it calls is `composer.connect`'s.
 */
export interface ComposerOptions extends ComposerConfig {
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
  placeholderDecoration?: boolean | undefined;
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
  upload?: MediaUpload | undefined;
}

/** What `composerOf` reads. */
export interface ComposerState {
  /** Sent, and its `onSend` hasn't settled. */
  pending: boolean;
  /** The files in the tray, in the order they were added. */
  attachments: readonly Attachment[];
  /** Editing a message already sent (`composerConfig`'s `editing`). */
  editing: boolean;
  /** Shown while the box is empty (`composerConfig`'s `placeholder`). */
  placeholder: string | null;
  /** A reply is coming in (`composerConfig`'s `streaming`): nothing sends, and `composer.stopReply` applies. */
  streaming: boolean;
}

/** What the app shows the box as, which can change while it runs: `composerConfig`'s input. */
export interface ComposerConfig {
  /**
   * Editing a message already sent: sending saves it, and the text stays while the save lands, for
   * the app to close the box; Escape cancels.
   */
  editing?: boolean | undefined;
  /**
   * Shown while the box is empty: its `aria-placeholder`, and `data-placeholder` on its block unless
   * `composer({ placeholderDecoration: false })`; null shows none.
   */
  placeholder?: string | null | undefined;
  /** A reply to the conversation is coming in: nothing sends until it ends, and `composer.stopReply` calls `onStop`. */
  streaming?: boolean | undefined;
}

/** A rule in `composer.sendRule`: why the message can't go, or null. */
export type SendRule = (state: EditorState) => string | null;
