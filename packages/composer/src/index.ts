import { openCompletion } from "@editor-components/autocomplete";
import {
  addEffects,
  defineCommand,
  defineEffect,
  defineFileDropHandler,
  defineFilePasteHandler,
  definePlugin,
  type Extension,
  effectOf,
  enter,
  getText,
  hasEffect,
  isEditable,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { continueList } from "@editor-components/extensions/list";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import type { MediaUpload, MediaUploadProgress } from "@editor-components/media";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** Which key sends: Enter (Shift+Enter is then a page's Enter), or ⌘Enter (Ctrl+Enter), leaving Enter to the text. */
export type SendKey = "enter" | "mod-enter";

/**
 * A file going out with the message: in the box's tray, not in its text. It is the box's state, so
 * it is never an edit, and other peers of a shared draft don't see it.
 */
export interface Attachment {
  /** Its own for as long as it is in the tray: a key, and what `removeAttachment` and `retryAttachment` take. */
  id: string;
  file: File;
  /** An object URL of an image, for its thumbnail; null for other files. The app's once sent. */
  preview: string | null;
  /**
   * `uploading` while the upload runs, `failed` when it rejected, `done` once in (at once, with no
   * `upload`). How far an upload has got is not here: it changes too often to be state
   * (`uploadProgressOf`).
   */
  status: "uploading" | "failed" | "done";
  /** Where the upload put the file; null with no `upload`, for the app to send the file itself. */
  src: string | null;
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

/** The store behind `UploadProgress`, which the plugin view writes as uploads report. */
class ProgressStore implements UploadProgress {
  private values = new Map<string, number>();
  private listeners = new Set<() => void>();
  get = (id: string): number | null => this.values.get(id) ?? null;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  set(id: string, value: number | null) {
    if (this.get(id) === value) return;
    if (value === null) this.values.delete(id);
    else this.values.set(id, value);
    for (const listener of this.listeners) listener();
  }
}

/** What `onSend` is given. */
export interface Message {
  /** The text: a mention as its text, blocks and line breaks as newlines, trimmed. */
  text: string;
  /** The document, for showing the message with its marks and mentions. */
  doc: Node;
  /** The files in the tray, each uploaded. */
  attachments: readonly Attachment[];
}

/** Options for the tray: `ComposerOptions.attachments`. */
export interface AttachmentOptions {
  /**
   * Uploads each file as it is attached, as `defineMediaUpload`'s does a media block's: it calls
   * `onProgress`, stops when `signal` aborts (the file was removed, or the box closed), and gives back
   * where the file went. Without it, a file is ready as soon as it is attached.
   */
  upload?: MediaUpload;
}

/** Options for `defineComposer`. */
export interface ComposerOptions {
  /**
   * Which key sends: Enter (the default; ⌘Enter sends too), or ⌘Enter alone. Shorthand for
   * `sendMessage.bind(["Mod-Enter"])`, which a preset's own bind overrides.
   */
  sendKey?: SendKey;
  /**
   * Called with the message. Return a promise to hold the box pending until it settles: send is off
   * while it is. A message that fails comes back into the box, if nothing has been typed since.
   */
  onSend?: (message: Message) => unknown;
  /**
   * Editing a message already sent: sending saves it, and the text stays while the save lands, for
   * the app to close the box; Escape cancels.
   */
  editing?: boolean;
  /** Called by `cancel()`, which Escape runs while editing: leave without saving. */
  onCancel?: () => void;
  /**
   * Called by `editLast()`, which ↑ runs in an empty box where a preset binds it (Slack's): open your
   * last message to edit. Without it, ↑ moves the caret as ever.
   */
  onEditLast?: () => void;
  /** Shown while the box is empty, and its `aria-placeholder`. */
  placeholder?: string;
  /** Takes files pasted or dropped in the box: attach them. Return false to leave them to the tray, or the editor. */
  onFiles?: (files: File[]) => boolean | undefined;
  /**
   * A tray of files that go with the message: files pasted or dropped go to it, and
   * `addAttachments(files)` adds them. The message can be sent with no text once each has uploaded.
   */
  attachments?: AttachmentOptions;
}

/** What `composerOf` reads. */
export interface ComposerState {
  /** Sent, and its `onSend` hasn't settled. */
  pending: boolean;
  /** The files in the tray, in the order they were added. */
  attachments: readonly Attachment[];
  /** Editing a message already sent (`ComposerOptions.editing`). */
  editing: boolean;
}

/** A message on its way out. */
interface Sent {
  doc: Node;
  attachments: readonly Attachment[];
}

interface PluginState {
  /** The message sent, while its `onSend` is unsettled. */
  pending: Sent | null;
  /** The tray, or null with no `attachments` option. */
  attachments: readonly Attachment[] | null;
  editing: boolean;
  /** How many times `cancel()` ran: the view calls `onCancel` as it goes up. */
  cancels: number;
  /** Whether there is an `onEditLast`, and how many times `editLast()` ran. */
  editsLast: boolean;
  editLasts: number;
  /** How far the uploads have got: the same store for the editor's life, written outside transactions. */
  progress: ProgressStore;
}

const key = new PluginKey<PluginState>("composer");

/** The message going out. */
const sending = defineEffect<Sent>();
/** Its `onSend` settled; with the message, when it failed and comes back. */
const settled = defineEffect<Sent | null>();
/** Leave without saving. */
const cancelled = defineEffect<null>();
/** Open the last message sent, to edit. */
const editingLast = defineEffect<null>();
/** Files into the tray. */
const attached = defineEffect<readonly Attachment[]>();
/** A file out of it. */
const detached = defineEffect<string>();
/** An upload's news: how far it has got, that it is in, that it failed, or that it starts again. */
const uploaded = defineEffect<{ id: string } & Partial<Pick<Attachment, "status" | "src">>>();

/** A transaction that only changes the box's own state: not an edit, so not an undo step. */
const ui = (tr: Transaction) => tr.setMeta("addToHistory", false);

const none: readonly Attachment[] = [];

/** The composer's state, or null in an editor without `defineComposer`. */
export function composerOf(state: EditorState): ComposerState | null {
  const value = key.getState(state);
  return value ? { pending: !!value.pending, attachments: value.attachments ?? none, editing: value.editing } : null;
}

const noProgress: UploadProgress = { get: () => null, subscribe: () => () => {} };

/** How far each upload in the tray has got: a store to subscribe to, the same one for the editor's life. */
export const uploadProgressOf = (state: EditorState): UploadProgress => key.getState(state)?.progress ?? noProgress;

/** The files in the tray: none without `defineComposer`'s `attachments`. */
export const attachmentsOf = (state: EditorState): readonly Attachment[] => key.getState(state)?.attachments ?? none;

/** The text that would be sent: mentions as their text, trimmed. */
const textOf = (doc: Node) => getText(doc, "\n").trim();

/** Whether there is nothing to send: no text (a mention counts) and no files attached. */
export function isEmpty(state: EditorState): boolean {
  return !textOf(state.doc) && !attachmentsOf(state).length;
}

/** Whether a message was sent and its `onSend` hasn't settled. */
export const isPending = (state: EditorState): boolean => !!key.getState(state)?.pending;

/**
 * Send the message: `onSend` gets it, and the box and its tray empty (or, editing, keep it until the
 * save lands). Applies when there is something to send, every file has uploaded, nothing is pending,
 * and the editor can edit.
 */
export const send = (): Command => (state, dispatch) => {
  const value = key.getState(state);
  if (!value || value.pending || isEmpty(state) || !isEditable(state)) return false;
  const attachments = value.attachments ?? none;
  if (attachments.some((a) => a.status !== "done")) return false;
  if (dispatch) {
    const tr = addEffects(state.tr, sending.of({ doc: state.doc, attachments }));
    // Undo brings a sent message back, as it would any deleted text.
    dispatch(value.editing ? ui(tr) : tr.delete(0, state.doc.content.size));
  }
  return true;
};

/** Leave the edit without saving: `onCancel`. Applies only while editing. */
export const cancel = (): Command => (state, dispatch) => {
  if (!key.getState(state)?.editing) return false;
  dispatch?.(ui(addEffects(state.tr, cancelled.of(null))));
  return true;
};

/** Open your last message to edit: `onEditLast`. Applies in an empty box, not itself editing, that has one. */
export const editLast = (): Command => (state, dispatch) => {
  const value = key.getState(state);
  if (!value?.editsLast || value.editing || value.pending || !isEmpty(state)) return false;
  dispatch?.(ui(addEffects(state.tr, editingLast.of(null))));
  return true;
};

let lastId = 0;
const newId = () => `attachment-${++lastId}`;

/**
 * Put files in the tray, after those there: each uploads as it goes in, through the tray's `upload`.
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
          id: newId(),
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

/**
 * Open a menu as typing its trigger would: `/`, `@`, `:`. The trigger goes in at the cursor, after a
 * space where the cursor follows a word, and the list opens on it. For a button of yours, beside the
 * text: `useCommand()(openMenu("/"))`.
 */
export const openMenu =
  (trigger: string): Command =>
  (state, dispatch, view) => {
    if (!isEditable(state)) return false;
    if (dispatch) {
      const before = state.selection.$from.nodeBefore?.text?.slice(-1);
      dispatch(state.tr.insertText(before && !/\s/.test(before) ? ` ${trigger}` : trigger).scrollIntoView());
      // Typed text opens a list as it goes in; text a command puts in asks for it.
      if (view) openCompletion()(view.state, view.dispatch);
    }
    return true;
  };

/** The `/` menu, at the cursor. */
export const openSlashMenu = (): Command => openMenu("/");
/** The `@` menu, at the cursor. */
export const openMentionMenu = (): Command => openMenu("@");
/** The `:` emoji menu, at the cursor. */
export const openEmojiMenu = (): Command => openMenu(":");

/**
 * Calls `onSend` for each message that goes out, and `onCancel`, after the transaction that asked
 * is applied: commands stay free of side effects, and a dry run (no `dispatch`) calls nothing. Runs
 * the tray's uploads: one for each file that is `uploading`, stopped when the file leaves.
 */
class ComposerView {
  /** Each upload running, by its file's id. */
  private readonly running = new Map<string, AbortController>();

  constructor(
    private readonly view: EditorView,
    private readonly options: ComposerOptions,
  ) {
    this.sync(none, key.getState(view.state)?.attachments ?? none);
  }

  update(view: EditorView, prev: EditorState) {
    const now = key.getState(view.state);
    const before = key.getState(prev);
    if (!now || !before) return;
    if (now.pending && now.pending !== before.pending) this.deliver(now.pending);
    if (now.cancels !== before.cancels) this.options.onCancel?.();
    if (now.editLasts !== before.editLasts) this.options.onEditLast?.();
    if (now.attachments !== before.attachments) this.sync(before.attachments ?? none, now.attachments ?? none, now.pending);
  }

  destroy() {
    for (const controller of this.running.values()) controller.abort();
    this.running.clear();
    for (const a of attachmentsOf(this.view.state)) if (a.preview) URL.revokeObjectURL(a.preview);
  }

  /** How far the uploads have got: the store in the plugin's state, the same for the editor's life. */
  private get progress() {
    const value = key.getState(this.view.state);
    if (!value) throw new Error("The composer's plugin view outlived its plugin.");
    return value.progress;
  }

  /** Start the uploads the tray wants, stop those it no longer has, and let go of removed previews. */
  private sync(before: readonly Attachment[], now: readonly Attachment[], sent?: Sent | null) {
    const ids = new Set(now.map((a) => a.id));
    for (const a of before) if (!ids.has(a.id)) this.progress.set(a.id, null);
    for (const [id, controller] of this.running)
      if (!ids.has(id)) {
        controller.abort();
        this.running.delete(id);
      }
    // A sent file's preview is the app's now, to show the message with.
    const kept = new Set(sent?.attachments.map((a) => a.id));
    for (const a of before) if (!ids.has(a.id) && !kept.has(a.id) && a.preview) URL.revokeObjectURL(a.preview);
    for (const a of now) if (a.status === "uploading" && !this.running.has(a.id)) this.upload(a);
  }

  private upload(attachment: Attachment) {
    const { id } = attachment;
    const upload = this.options.attachments?.upload;
    const report = (news: Omit<Parameters<typeof uploaded.of>[0], "id">) => {
      const { view } = this;
      if (view.isDestroyed || !attachmentsOf(view.state).some((a) => a.id === id)) return;
      view.dispatch(ui(addEffects(view.state.tr, uploaded.of({ id, ...news }))));
    };
    if (!upload) return report({ status: "done" });
    const progress = this.progress;
    // From nothing, on a retry too.
    progress.set(id, null);
    const controller = new AbortController();
    const { signal } = controller;
    this.running.set(id, controller);
    let last = -1;
    const onProgress = ({ loaded, total }: MediaUploadProgress) => {
      // Whole percents, as a media block's: a redraw per packet would be too many.
      const percent = Math.round((total > 0 ? Math.min(1, Math.max(0, loaded / total)) : 0) * 100);
      if (signal.aborted || percent === last) return;
      last = percent;
      // Not a transaction: a tick redraws the bar that shows it, not the editor.
      progress.set(id, percent / 100);
    };
    const settle = (news: Omit<Parameters<typeof uploaded.of>[0], "id">) => {
      if (signal.aborted) return;
      this.running.delete(id);
      report(news);
    };
    Promise.resolve()
      .then(() => upload(attachment.file, { onProgress, signal }))
      .then(
        ({ src }) => {
          if (!signal.aborted) progress.set(id, 1);
          settle({ status: "done", src });
        },
        () => {
          if (!signal.aborted) progress.set(id, null);
          settle({ status: "failed" });
        },
      );
  }

  /** A plain value settles at once; a promise when it does. A failed message comes back into an empty box. */
  private deliver(sent: Sent) {
    const { doc, attachments } = sent;
    const message = { text: textOf(doc), doc, attachments };
    const settle = (failed: boolean) => {
      const { view } = this;
      const value = key.getState(view.state);
      if (view.isDestroyed || value?.pending !== sent) return;
      const back = failed && !value.editing && !textOf(view.state.doc) && !value.attachments?.length;
      const tr = ui(addEffects(view.state.tr, settled.of(back ? sent : null)));
      if (back) tr.replaceWith(0, view.state.doc.content.size, doc.content);
      view.dispatch(tr);
    };
    Promise.resolve()
      .then(() => this.options.onSend?.(message))
      .then(
        () => settle(false),
        () => settle(true),
      );
  }
}

/** The tray after `tr`: emptied by a send, given back by one that failed, and changed by its own effects. */
function trayAfter(tr: Transaction, tray: readonly Attachment[], sent: boolean): readonly Attachment[] {
  let next = sent ? none : tray;
  const back = effectOf(tr, settled);
  if (back && !next.length) next = back.attachments;
  const added = effectOf(tr, attached);
  if (added) next = [...next, ...added];
  const gone = effectOf(tr, detached);
  if (gone) next = next.filter((a) => a.id !== gone);
  const news = effectOf(tr, uploaded);
  if (news) next = next.map((a) => (a.id === news.id ? { ...a, ...news } : a));
  return next;
}

function composerPlugin(options: ComposerOptions) {
  return new Plugin<PluginState>({
    key,
    state: {
      init: () => ({
        pending: null,
        attachments: options.attachments ? none : null,
        editing: !!options.editing,
        cancels: 0,
        editsLast: !!options.onEditLast,
        editLasts: 0,
        progress: new ProgressStore(),
      }),
      apply(tr, value) {
        const sent = effectOf(tr, sending);
        const pending = sent ?? (hasEffect(tr, settled) ? null : value.pending);
        const cancels = value.cancels + (hasEffect(tr, cancelled) ? 1 : 0);
        const editLasts = value.editLasts + (hasEffect(tr, editingLast) ? 1 : 0);
        const attachments = value.attachments && trayAfter(tr, value.attachments, !!sent && !value.editing);
        if (pending === value.pending && attachments === value.attachments && cancels === value.cancels && editLasts === value.editLasts) return value;
        return { ...value, pending, attachments, cancels, editLasts };
      },
    },
    view: (view) => new ComposerView(view, options),
  });
}

/*
 * The box's keys, as named commands: a preset or an app moves one to other keys with `bind`
 * (`sendMessage.bind(["Mod-Enter"])`), takes it off them with `bind([])`, or claims its key first
 * with a handler (`sendMessage.handler(continueList())`, Enter in a list). They are bound at high
 * priority, above the text's own Enter, Escape and arrows, and below a menu's (highest), so an open
 * `@` menu takes Enter and Escape first.
 */

/** Send the message (`send()`). With nothing to send, the key still does nothing else, as in every chat box; while an IME composes, it is the IME's. */
export const sendMessage = defineCommand({
  name: "sendMessage",
  keys: ["Enter", "Mod-Enter"],
  priority: Priority.high,
  fallback: (state, dispatch, view) => !view?.composing && (send()(state, dispatch) || !!key.getState(state)),
});

/** A new line: what Enter is in a page (`enter`), the next list item, a line in code, else a new paragraph. */
export const newLine = defineCommand({ name: "newLine", keys: ["Shift-Enter"], priority: Priority.high, fallback: enter });

/** Leave the edit without saving (`cancel()`), while editing. */
export const cancelEdit = defineCommand({ name: "cancelEdit", keys: ["Escape"], priority: Priority.high, fallback: cancel() });

/** Open your last message to edit (`editLast()`), from an empty box. Not bound unless a preset adds `editLastMessage.keymap`. */
export const editLastMessage = defineCommand({ name: "editLastMessage", keys: ["ArrowUp"], priority: Priority.high, fallback: editLast() });

/**
 * A message box's behaviour, for any schema: its keys (`sendMessage`, `newLine`, `cancelEdit`, and
 * a preset's), a pending send while `onSend`'s promise settles, an edit mode whose Escape cancels,
 * the placeholder, a tray of files that upload as they go in (`attachments`), and files pasted or
 * dropped going to `onFiles`, else to the tray. Read `composerOf`, `isEmpty`, `isPending` and
 * `attachmentsOf`; run `send()`, `cancel()`, `editLast()`, `addAttachments(files)`,
 * `removeAttachment(id)`, `retryAttachment(id)`, and `openSlashMenu()` and the like for a button
 * that opens a menu.
 */
export function defineComposer(options: ComposerOptions = {}): Extension {
  const { sendKey = "enter", placeholder, onFiles, attachments } = options;
  const files =
    (onFiles || attachments) &&
    ((files: File[], view: EditorView) => (!!onFiles && onFiles(files) !== false) || (!!attachments && addAttachments(files)(view.state, view.dispatch)));
  return union(
    definePlugin(composerPlugin(options)),
    sendMessage.keymap,
    newLine.keymap,
    cancelEdit.keymap,
    // ⌘Enter alone sends, and Enter is the text's: `sendMessage.bind(["Mod-Enter"])` under any preset's bind.
    sendKey === "mod-enter" ? withPriority(sendMessage.bind(["Mod-Enter"]), Priority.lowest) : union(),
    placeholder ? definePlaceholder({ text: placeholder, strategy: "doc" }) : union(),
    // Before a media block's handlers: in a message box, files are the message's, not its text's.
    files
      ? withPriority(
          union(
            defineFilePasteHandler(({ files: pasted, view }) => files(pasted, view)),
            defineFileDropHandler(({ files: dropped, view }) => files(dropped, view)),
          ),
          Priority.high,
        )
      : union(),
  );
}

/*
 * Each host's keys in a message box, as plain arrays of extensions: spread one into the composer's
 * extension and add to it, or override a key above it. They bind the composer's named commands, so a
 * preset says where `sendMessage` and `newLine` sit, not what they do. A menu's Enter and Escape are
 * bound higher than any of these, so an open menu takes them first; an IME's Enter never sends.
 *
 *   [...composerPresets.linearComment, sendMessage.bind(["Mod-Enter", "Alt-Enter"])]  // one more key
 *   [...composerPresets.chat, newLine.bind([])]                                        // Shift+Enter does nothing
 */

/** ChatGPT and Claude: Enter sends (⌘Enter too), Shift+Enter is a new line. */
const chat: readonly Extension[] = [sendMessage.bind(["Enter", "Mod-Enter"]), newLine.bind(["Shift-Enter"])];

/**
 * Slack: Enter sends and Shift+Enter is a new line, but in a list both start the next item, and on
 * an empty one leave the whole list; ↑ in an empty box edits your last message (`onEditLast`).
 */
const slack: readonly Extension[] = [
  ...chat,
  sendMessage.handler(continueList({ leave: "list" })),
  newLine.handler(continueList({ leave: "list" })),
  editLastMessage.keymap,
];

/** Linear's issue comments: ⌘Enter sends, and Enter is the text's (a new line, the next item). */
const linearComment: readonly Extension[] = [sendMessage.bind(["Mod-Enter"]), newLine.bind(["Shift-Enter"])];

/** Notion's comments: Enter sends, Shift+Enter is a new line. */
const notionComment: readonly Extension[] = chat;

/** The keys of each host's message box: `union(...composerPresets.slack, defineMessage())`. */
export const composerPresets = { chat, slack, linearComment, notionComment } as const;

/** A host whose keys `composerPresets` has. */
export type ComposerPreset = keyof typeof composerPresets;
