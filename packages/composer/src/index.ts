import {
  addEffects,
  defineCommand,
  defineEffect,
  defineFacet,
  defineFileDropHandler,
  defineFilePasteHandler,
  definePlugin,
  type Extension,
  effectOf,
  enter,
  facetValue,
  getText,
  hasEffect,
  isEditable,
  onEffect,
  Priority,
  union,
  withPriority,
} from "@editor-components/core";
import { continueList } from "@editor-components/extensions/list";
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import type { MediaUpload, MediaUploadProgress } from "@editor-components/media";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, Selection, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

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

/** Options for `defineComposer`: what the box can do. What it calls is `connectComposer`'s. */
export interface ComposerOptions {
  /**
   * A tray of files that go with the message: files pasted or dropped go to it, and
   * `addAttachments(files)` adds them. The message can be sent with no text once each has uploaded.
   */
  attachments?: boolean;
  /**
   * Mark the empty box's block with the placeholder, as `data-placeholder`, for CSS to draw. On by
   * default; off, the placeholder is only the text's `aria-placeholder` (and `Composer.Content`'s
   * name), for a box that draws its own (`[data-slot=composer][data-empty]`).
   */
  placeholderDecoration?: boolean;
}

/**
 * What the box calls, given by the app that shows it: `Composer.Root`'s props in React, or
 * `connectComposer(view, handlers)` without. Each is read when it is needed, so a handler can change
 * while the box runs.
 */
export interface ComposerHandlers {
  /**
   * Called with the message. Return a promise to hold the box pending until it settles: send is off
   * while it is. A message that fails comes back into the box, if nothing has been typed since.
   */
  onSend?: (message: Message) => unknown;
  /**
   * Called with the reason when a send is refused (`refuseSend`): the send key, the Send button or
   * `send()` was pressed with a message a rule holds back. Say why here (a toast); the rule itself
   * only answers.
   */
  onRefused?: (reason: string) => void;
  /** Called by `cancelEdit`, which Escape runs while editing: leave without saving. */
  onCancel?: () => void;
  /**
   * Called by `editLastMessage`, which ↑ runs in an empty box with `editLastOnArrowUp()`: open your
   * last message to edit. Without it, ↑ moves the caret as ever.
   */
  onEditLast?: () => void;
  /** Takes the files pasted or dropped in the box, for an app that keeps files itself. Without it, they go to the tray, or to the editor. */
  onFiles?: (files: File[]) => void;
  /**
   * Uploads each file put in the tray, as `defineMediaUpload`'s does a media block's: it calls
   * `onProgress`, stops when `signal` aborts (the file was removed, or the box closed), and gives back
   * where the file went. Without it, a file is ready as soon as it is attached.
   */
  upload?: MediaUpload;
}

/** What `composerOf` reads. */
export interface ComposerState {
  /** Sent, and its `onSend` hasn't settled. */
  pending: boolean;
  /** The files in the tray, in the order they were added. */
  attachments: readonly Attachment[];
  /** Editing a message already sent (`configureComposer({ editing })`). */
  editing: boolean;
  /** Shown while the box is empty (`configureComposer({ placeholder })`). */
  placeholder: string | null;
}

/** What `configureComposer` sets: what the app shows the box as, which can change while it runs. */
export interface ComposerConfig {
  /**
   * Editing a message already sent: sending saves it, and the text stays while the save lands, for
   * the app to close the box; Escape cancels.
   */
  editing?: boolean;
  /**
   * Shown while the box is empty: its `aria-placeholder`, and `data-placeholder` on its block unless
   * `defineComposer({ placeholderDecoration: false })`; null shows none.
   */
  placeholder?: string | null;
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
  placeholder: string | null;
  /** How far the uploads have got: the same store for the editor's life, written outside transactions. */
  progress: ProgressStore;
}

const key = new PluginKey<PluginState>("composer");

/** The message going out. */
const sending = defineEffect<Sent>();
/** Its `onSend` settled; with the message, when it failed and comes back. */
const settled = defineEffect<Sent | null>();
/** Leave without saving: an event, which `onCancel` hears. */
const cancelled = defineEffect<null>();
/** Open the last message sent, to edit: an event, which `onEditLast` hears. */
const editingLast = defineEffect<null>();
/** A send was refused, for this reason: an event, which `onRefused` hears. */
const refused = defineEffect<string>();

/** Why the message can't go, or null: a rule `refuseSend` adds. */
export type SendRule = (state: EditorState) => string | null;

const sendRules = defineFacet<SendRule>({ name: "sendRules" });

/**
 * The tray was asked to take focus (`focusAttachments`, ← or ↑ from the start of the text): an event,
 * not state. `Composer.Attachments` hears it and focuses its last file; a tray of your own listens
 * with `useEffectListener(trayFocusRequested, …)`.
 */
export const trayFocusRequested = defineEffect<null>();
/** What the app shows the box as. */
const configured = defineEffect<ComposerConfig>();
/** Files into the tray. */
const attached = defineEffect<readonly Attachment[]>();
/** A file out of it. */
const detached = defineEffect<string>();
/** An upload's news: how far it has got, that it is in, that it failed, or that it starts again. */
const uploaded = defineEffect<{ id: string } & Partial<Pick<Attachment, "status" | "src">>>();

/** A transaction that only changes the box's own state: not an edit, so not an undo step. */
const ui = (tr: Transaction) => tr.setMeta("addToHistory", false);

const none: readonly Attachment[] = [];

/*
 * What the box calls lives with its view, not in its state: the app connects it as it shows the box
 * (`Composer.Root`), and a handler read when it is needed is never a stale one.
 */
const hosts = new WeakMap<EditorView, ComposerHandlers>();
const noHandlers: ComposerHandlers = {};
const handlersOf = (view: EditorView | undefined): ComposerHandlers => (view && hosts.get(view)) || noHandlers;

/**
 * Give the box in `view` what it calls: `onSend`, `onRefused`, `onCancel`, `onEditLast`, `onFiles` and `upload`.
 * `Composer.Root` does this from its props; call it yourself for a box without React. Each handler is
 * read when it is needed, so a getter keeps one live. Returns the disconnect.
 */
export function connectComposer(view: EditorView, handlers: ComposerHandlers): () => void {
  hosts.set(view, handlers);
  return () => {
    if (hosts.get(view) === handlers) hosts.delete(view);
  };
}

/** The composer's state, or null in an editor without `defineComposer`. */
export function composerOf(state: EditorState): ComposerState | null {
  const value = key.getState(state);
  if (!value) return null;
  const { pending, attachments, editing, placeholder } = value;
  return { pending: !!pending, attachments: attachments ?? none, editing, placeholder };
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

/** Whether a message would go but for the rules: there is something to send, every file is in, nothing is pending, and the editor can edit. */
function ready(state: EditorState): boolean {
  const value = key.getState(state);
  return !!value && !value.pending && !isEmpty(state) && isEditable(state) && (value.attachments ?? none).every((a) => a.status === "done");
}

/**
 * Why the message can't go, from the first `refuseSend` rule that says, or null. Null too while
 * there is nothing to send: a rule is asked only about a message that would otherwise go.
 */
export function sendRefusalOf(state: EditorState): string | null {
  if (!ready(state)) return null;
  for (const rule of facetValue(state, sendRules)) {
    const reason = rule(state);
    if (reason) return reason;
  }
  return null;
}

/**
 * A rule that holds a message back: `rule(state)` gives the reason it can't go, or null. It is a
 * question, asked whenever anything wants to know whether the box can send (a Send button drawing
 * itself disabled), so it has no effects of its own; the box says the reason to `onRefused` once,
 * when a send is actually refused. Rules are asked in priority order, and the first reason wins.
 *
 * ```ts
 * refuseSend((state) => (state.doc.textContent.length > 4000 ? "Messages are 4,000 characters at most" : null));
 * ```
 */
export const refuseSend = (rule: SendRule): Extension<never, never> => sendRules.of(rule);

/**
 * Send the message: `onSend` gets it, and the box and its tray empty (or, editing, keep it until the
 * save lands). Applies when there is something to send, every file has uploaded, nothing is pending,
 * the editor can edit, and no `refuseSend` rule holds it back.
 */
export const send = (): Command => (state, dispatch) => {
  const value = key.getState(state);
  if (!value || !ready(state) || sendRefusalOf(state) !== null) return false;
  if (dispatch) {
    const tr = addEffects(state.tr, sending.of({ doc: state.doc, attachments: value.attachments ?? none }));
    // Undo brings a sent message back, as it would any deleted text.
    dispatch(value.editing ? ui(tr) : tr.delete(0, state.doc.content.size));
  }
  return true;
};

/** Refuse the send: `onRefused` hears why. Applies when a rule holds back a message that would otherwise go. */
const refuse = (): Command => (state, dispatch) => {
  const reason = sendRefusalOf(state);
  if (reason === null) return false;
  dispatch?.(ui(addEffects(state.tr, refused.of(reason))));
  return true;
};

/** Leave the edit without saving: `onCancel`. Applies only while editing. */
const cancel = (): Command => (state, dispatch) => {
  if (!key.getState(state)?.editing) return false;
  dispatch?.(ui(addEffects(state.tr, cancelled.of(null))));
  return true;
};

/** Open your last message to edit: `onEditLast`. Applies in an empty box, not itself editing, whose app has an `onEditLast`. */
const editLast = (): Command => (state, dispatch, view) => {
  const value = key.getState(state);
  if (!value || !handlersOf(view).onEditLast || value.editing || value.pending || !isEmpty(state)) return false;
  dispatch?.(ui(addEffects(state.tr, editingLast.of(null))));
  return true;
};

let lastId = 0;
const newId = () => `attachment-${++lastId}`;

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

/** The caret at the very start of the text, with files in the tray: an arrow back from there goes into it. */
const intoTray: Command = (state, dispatch) => {
  const { selection, doc } = state;
  if (!attachmentsOf(state).length || !selection.empty || selection.from !== Selection.atStart(doc).from) return false;
  dispatch?.(ui(addEffects(state.tr, trayFocusRequested.of(null))));
  return true;
};

/**
 * Calls `onSend` for each message that goes out, after the transaction that sent it is applied:
 * commands stay free of side effects, and a dry run (no `dispatch`) calls nothing. Runs the tray's
 * uploads: one for each file that is `uploading`, stopped when the file leaves. Every handler is the
 * one connected to the view at the time.
 */
class ComposerView {
  /** Each upload running, by its file's id. */
  private readonly running = new Map<string, AbortController>();

  constructor(private readonly view: EditorView) {
    this.sync(none, key.getState(view.state)?.attachments ?? none);
  }

  private get handlers() {
    return handlersOf(this.view);
  }

  update(view: EditorView, prev: EditorState) {
    const now = key.getState(view.state);
    const before = key.getState(prev);
    if (!now || !before) return;
    if (now.pending && now.pending !== before.pending) this.deliver(now.pending);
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
    const { upload } = this.handlers;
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
      .then(() => this.handlers.onSend?.(message))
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

function composerPlugin(attachments: boolean) {
  return new Plugin<PluginState>({
    key,
    state: {
      init: () => ({
        pending: null,
        attachments: attachments ? none : null,
        editing: false,
        placeholder: null,
        progress: new ProgressStore(),
      }),
      apply(tr, value) {
        const sent = effectOf(tr, sending);
        const pending = sent ?? (hasEffect(tr, settled) ? null : value.pending);
        const config = effectOf(tr, configured);
        const editing = config?.editing ?? value.editing;
        const placeholder = config?.placeholder === undefined ? value.placeholder : config.placeholder;
        const tray = value.attachments && trayAfter(tr, value.attachments, !!sent && !value.editing);
        if (pending === value.pending && tray === value.attachments && editing === value.editing && placeholder === value.placeholder) return value;
        return { ...value, pending, attachments: tray, editing, placeholder };
      },
    },
    view: (view) => new ComposerView(view),
  });
}

/*
 * The box's keys, as named commands: a key runs one, so a key, a button and a phone's return key do
 * the same. The behaviours below bind them (`sendOnEnter()`), and an app moves one with `bind`
 * (`sendMessage.bind(["Mod-Enter"])`), takes it off its keys with `bind([])`, or claims its key first
 * with a handler (`sendMessage.handler(continueList())`). They are bound at high priority, above the
 * text's own Enter, Escape and arrows, and below a menu's (highest), so an open `@` menu takes Enter
 * and Escape first.
 */

/**
 * Send the message (`send()`), or, when a `refuseSend` rule holds it back, tell `onRefused` why. With
 * nothing to send, the key still does nothing else, as in every chat box; while an IME composes, it
 * is the IME's. The Send button (`Composer.Send`, `useComposer().send()`) runs it too, so a handler on
 * it applies to every send; a handler for the keys alone is a `keyHandler` (`continueListOnSend()`).
 * A rule about whether a message may go is `refuseSend`, not a handler: a handler is a command, run
 * without `dispatch` whenever something asks whether it applies.
 */
export const sendMessage = defineCommand({
  name: "sendMessage",
  keys: ["Enter", "Mod-Enter"],
  priority: Priority.high,
  fallback: (state, dispatch, view) => !view?.composing && (send()(state, dispatch) || refuse()(state, dispatch) || !!key.getState(state)),
});

/** A new line: what Enter is in a page (`enter`), the next list item, a line in code, else a new paragraph. */
export const newLine = defineCommand({ name: "newLine", keys: ["Shift-Enter"], priority: Priority.high, fallback: enter });

/** Leave the edit without saving (`onCancel`). Applies only while editing. */
export const cancelEdit = defineCommand({ name: "cancelEdit", keys: ["Escape"], priority: Priority.high, fallback: cancel() });

/**
 * Open your last message to edit (`onEditLast`), from an empty box whose app has an `onEditLast`.
 * Bound only by `editLastOnArrowUp()`.
 */
export const editLastMessage = defineCommand({ name: "editLastMessage", keys: ["ArrowUp"], priority: Priority.high, fallback: editLast() });

/**
 * Move focus from the start of the text into the tray, to its last file (`Composer.Attachments`
 * takes it). Bound to ← and ↑ in a box with `attachments`.
 */
export const focusAttachments = defineCommand({ name: "focusAttachments", keys: ["ArrowLeft", "ArrowUp"], priority: Priority.high, fallback: intoTray });

/*
 * Key behaviours: which key runs which of the box's commands, each a plain extension to `union` into
 * the box's. Each binds one command (`command.bind(keys)`), so pick one per command; a bind placed
 * above another, at a higher priority, wins. With none, the box sends on Enter, starts a line on
 * Shift+Enter and cancels an edit on Escape: `sendOnEnter()`, `newLineOnShiftEnter()` and
 * `cancelOnEscape()`.
 *
 *   union(sendOnModEnter(), newLineOnEnter())        // ⌘Enter sends, Enter starts a line
 *   union(continueListOnSend(), editLastOnArrowUp())  // in a list Enter adds an item; ↑ edits your last
 *   union(sendOnModEnter(), withPriority(sendMessage.bind(["Mod-Enter", "Alt-Enter"]), Priority.high))  // and Alt+Enter
 */

/** Enter sends, and ⌘Enter (Ctrl+Enter) too. The default. */
export const sendOnEnter = (): Extension => sendMessage.bind(["Enter", "Mod-Enter"]);

/** ⌘Enter (Ctrl+Enter) sends, and Enter is the text's: pair it with `newLineOnEnter()`. */
export const sendOnModEnter = (): Extension => sendMessage.bind(["Mod-Enter"]);

/** Shift+Enter starts a line: the next list item, a line in code, else a new paragraph. The default. */
export const newLineOnShiftEnter = (): Extension => newLine.bind(["Shift-Enter"]);

/** Enter starts a line, and Shift+Enter too, for a box that sends on ⌘Enter (`sendOnModEnter()`). */
export const newLineOnEnter = (): Extension => newLine.bind(["Enter", "Shift-Enter"]);

/** Escape leaves an edit without saving (`onCancel`), and is the editor's own otherwise. The default. */
export const cancelOnEscape = (): Extension => cancelEdit.bind(["Escape"]);

/** ↑ in an empty box opens your last message to edit (`onEditLast`); with text, or without `onEditLast`, it moves the caret. */
export const editLastOnArrowUp = (): Extension => editLastMessage.bind(["ArrowUp"]);

/**
 * In a list, the keys that send and start a line both start the next item, and on an empty item
 * leave the whole list; out of a list, they send and start a line as ever. The Send button still
 * sends: it is the send key's only (`sendMessage.keyHandler`).
 */
export const continueListOnSend = (): Extension =>
  union(sendMessage.keyHandler(continueList({ leave: "list" })), newLine.handler(continueList({ leave: "list" })));

/** Files pasted or dropped in the box: the app's `onFiles`, else the tray, else on to the editor. */
function takeFiles(files: File[], view: EditorView): boolean {
  const { onFiles } = handlersOf(view);
  if (!onFiles) return addAttachments(files)(view.state, view.dispatch);
  onFiles(files);
  return true;
}

/**
 * A message box's behaviour, for any schema, in any editor: its keys (Enter sends, Shift+Enter starts
 * a line, Escape cancels an edit; a key behaviour such as `sendOnModEnter()` moves one), a pending
 * send while `onSend`'s promise settles, an edit mode and a placeholder (`configureComposer`), a tray
 * of files that upload as they go in (`attachments`), and files pasted or dropped going to `onFiles`,
 * else to the tray. What it calls is the app's, connected to the view (`Composer.Root`, or
 * `connectComposer`). Read `composerOf`, `isEmpty`, `isPending` and `attachmentsOf`; run `send()`,
 * `addAttachments(files)`, `removeAttachment(id)` and `retryAttachment(id)`.
 */
export function defineComposer({ attachments = false, placeholderDecoration = true }: ComposerOptions = {}): Extension {
  return union(
    definePlugin(composerPlugin(attachments)),
    // `cancelEdit`, `editLastMessage` and a refused send are events: the handler connected to the view now hears each, once.
    onEffect(cancelled, (_, { view }) => handlersOf(view).onCancel?.()),
    onEffect(editingLast, (_, { view }) => handlersOf(view).onEditLast?.()),
    onEffect(refused, (reason, { view }) => handlersOf(view).onRefused?.(reason)),
    // The defaults' keys, with no bind: a key behaviour anywhere in the editor moves them.
    sendMessage.keymap,
    newLine.keymap,
    cancelEdit.keymap,
    attachments ? focusAttachments.keymap : union(),
    definePlaceholder({ text: (_, state) => key.getState(state)?.placeholder ?? null, strategy: "doc", decoration: placeholderDecoration }),
    // Before a media block's handlers: in a message box, files are the message's, not its text's.
    withPriority(
      union(
        defineFilePasteHandler(({ files, view }) => takeFiles(files, view)),
        defineFileDropHandler(({ files, view }) => takeFiles(files, view)),
      ),
      Priority.high,
    ),
  );
}
