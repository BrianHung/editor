import {
  StateEffect,
  logWarning,
  transactionListener,
  type TransactionUpdate,
  ViewPlugin,
  Command,
  mode,
  enter,
  type Extension,
  keymap,
  Prec,
  union,
  plugin,
  effectsIn,
  isInCode,
  randomId,
  skipHistory,
  textSlice,
  arrowIsForward,
  leafText,
} from "@editor-components/core";
import type { MediaUploadProgress } from "@editor-components/media";
import { Plugin, type Transaction, type EditorState, Selection } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import {
  attached,
  attachmentsOf,
  configOf,
  detached,
  key,
  none,
  type PluginState,
  recalling,
  type Sent,
  sending,
  settled,
  messageText,
  ui,
  uploaded,
  type Attachment,
  type AttachmentFiles,
  type ComposerHandlers,
  type SentAttachment,
  type SentMessage,
  type UploadProgress,
  type AttachmentFile,
  type Attaching,
  cancelled,
  editingLast,
  stopped,
  isComposerEmpty,
  ready,
  refused,
  refusalOf,
  sendRefusalOf,
  trayFocusRequested,
} from "./state";
import { history } from "@editor-components/extensions/history";
import { list } from "@editor-components/extensions/list";

/** The largest text file read for its text: past it, counting lines isn't worth holding it all. */
const READ_LIMIT = 1 << 20;

/**
 * The tray's files in one view, by attachment id, with an image's object URL: beside the view, as
 * its upload progress is, never in its state, which holds only plain data.
 */
class FileStore implements AttachmentFiles {
  private files = new Map<string, AttachmentFile>();
  private listeners = new Set<() => void>();

  get = (id: string): AttachmentFile | null => this.files.get(id) ?? null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  ids(): string[] {
    return [...this.files.keys()];
  }

  /** Hold a file, and its `text` when it is text pasted; any other text file up to 1 MB is read for it. */
  add(id: string, file: File, text: string | null = null) {
    // An object URL is the origin's, not a window's: one made here shows in an editor in an iframe too.
    this.files.set(id, { file, preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null, text });
    this.changed();
    if (text === null && file.type.startsWith("text/") && file.size <= READ_LIMIT)
      // In a promise, so a browser without `Blob.text` fails quietly rather than throwing here.
      Promise.resolve()
        .then(() => file.text())
        .then(
          (read) => this.read(id, file, read),
          () => {},
        );
  }

  private read(id: string, file: File, text: string) {
    const held = this.files.get(id);
    if (held?.file !== file) return;
    this.files.set(id, { ...held, text });
    this.changed();
  }

  /** Let go of a file; its preview is revoked unless it went out with a message, whose app has it now. */
  delete(id: string, revoke: boolean) {
    const preview = this.files.get(id)?.preview;
    if (revoke && preview) URL.revokeObjectURL(preview);
    if (this.files.delete(id)) this.changed();
  }

  private changed() {
    for (const listener of this.listeners) listener();
  }
}

/**
 * Calls `onSend` for each message that goes out, after the transaction that sent it is applied:
 * commands stay free of side effects, and a dry run (no `dispatch`) calls nothing. Keeps the tray's
 * files and runs their uploads: one for each file that is `uploading`, stopped when the file leaves.
 * Every handler is the one connected to the view at the time. It hears each dispatch, in order
 * (`heard`), and takes each file from the attachment that holds it.
 */
class ComposerView {
  /** What the app connected (`composer.connect`). */
  handlers: ComposerHandlers | null = null;
  /** The tray's files, beside the view, never in its state, which holds only plain data. */
  readonly files = new FileStore();
  /** How far the uploads have got: a tick redraws the bar that shows it, not the editor. */
  readonly progress = new ProgressStore();
  /** Each upload running, by its file's id. */
  private readonly running = new Map<string, AbortController>();

  constructor(private readonly view: EditorView) {
    // A view made on a state another had (a box remounted) takes the files its tray already shows,
    // and hears how a send the other started ends.
    const value = key.getState(view.state);
    this.adopt(value?.attachments ?? none);
    const sent = value?.pending;
    const outcome = sent && deliveries.get(sent);
    if (sent && outcome) void outcome.then((failed) => this.settle(sent, failed));
  }

  /** Start the uploads the tray shows as running and nothing runs: the ones a box remounted mid-upload stopped. */
  resume() {
    for (const a of attachmentsOf(this.view.state)) if (a.status === "uploading" && !this.running.has(a.id)) this.upload(a);
  }

  heard({ startState, state }: TransactionUpdate) {
    const now = key.getState(state);
    const before = key.getState(startState);
    if (!now || !before) return;
    if (now.pending && now.pending !== before.pending) this.deliver(now.pending);
    if (now.attachments !== before.attachments || now.pending !== before.pending) this.sync(before, now);
  }

  destroy() {
    for (const controller of this.running.values()) controller.abort();
    this.running.clear();
    const sent = new Set(key.getState(this.view.state)?.pending?.attachments.map((a) => a.id));
    for (const id of this.files.ids()) this.files.delete(id, !sent.has(id));
  }

  /** Take each attachment's file from the attachment itself, not the transaction that attached it, which a gap doesn't hand over. */
  private adopt(tray: readonly Attachment[]) {
    for (const a of tray) {
      const held = attachedFiles.get(a);
      if (held && !this.files.get(a.id)) this.files.add(a.id, held.file, held.text);
    }
  }

  /**
   * Start the uploads the tray wants and stop those it no longer has. A file is kept while it is in
   * the tray or in a message being sent; one let go after its message went out leaves its preview
   * to the app.
   */
  private sync(before: PluginState, now: PluginState) {
    const tray = now.attachments ?? none;
    this.adopt(tray);
    const ids = new Set(tray.map((a) => a.id));
    for (const a of before.attachments ?? none) if (!ids.has(a.id)) this.progress.set(a.id, null);
    for (const [id, controller] of this.running)
      if (!ids.has(id)) {
        controller.abort();
        this.running.delete(id);
      }
    const sending = new Set(now.pending?.attachments.map((a) => a.id));
    const sent = new Set(before.pending?.attachments.map((a) => a.id));
    for (const id of this.files.ids()) if (!ids.has(id) && !sending.has(id)) this.files.delete(id, !sent.has(id));
    for (const a of tray) if (a.status === "uploading" && !this.running.has(a.id)) this.upload(a);
  }

  private upload(attachment: Attachment) {
    const { id } = attachment;
    const upload = this.handlers?.upload;
    const report = (news: Omit<Parameters<typeof uploaded.of>[0], "id">) => {
      const { view } = this;
      if (view.isDestroyed || !attachmentsOf(view.state).some((a) => a.id === id)) return;
      view.dispatch(ui(StateEffect.add(view.state.tr, uploaded.of({ id, ...news }))));
    };
    const file = this.files.get(id)?.file;
    if (!file) return report({ status: "failed" });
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
      .then(() => upload(file, { onProgress, signal }))
      .then(
        ({ src }) => {
          if (!signal.aborted) progress.set(id, 1);
          settle({ status: "done", src });
        },
        // The uploader's error is its own to report: the box shows the file failed, and offers it again.
        () => {
          if (!signal.aborted) progress.set(id, null);
          settle({ status: "failed" });
        },
      );
  }

  /** A plain value settles at once; a promise when it does. A failed message comes back into an empty box. */
  private deliver(sent: Sent) {
    const { doc } = sent;
    const attachments = sent.attachments.flatMap((a): SentAttachment[] => {
      const file = this.files.get(a.id);
      return file ? [{ ...a, ...file }] : [];
    });
    const message: SentMessage = { doc, attachments };
    const outcome = Promise.resolve()
      .then(() => this.handlers?.onSend?.(message))
      .then(
        () => false,
        (error: unknown) => {
          const report = this.handlers?.onSendError;
          if (report) report(error, message);
          else if (process.env.NODE_ENV !== "production")
            logWarning("composer/send-failed", `onSend failed, and the message came back into the box: ${String(error)}. Give onSendError to say so.`);
          return true;
        },
      );
    deliveries.set(sent, outcome);
    void outcome.then((failed) => this.settle(sent, failed));
  }

  /** `sent` went out, or `failed`: the box can send again, and a failed message comes back into an empty box. */
  private settle(sent: Sent, failed: boolean) {
    const { view } = this;
    const value = key.getState(view.state);
    if (view.isDestroyed || value?.pending !== sent) return;
    const back = failed && !configOf(view.state).editing && !messageText(view.state.doc) && !value.attachments?.length;
    const tr = ui(StateEffect.add(view.state.tr, settled.of(back ? sent : null)));
    if (back) tr.replaceWith(0, view.state.doc.content.size, sent.doc.content);
    view.dispatch(tr);
  }
}

/** How each send ended, whether it failed: a view mounted on the state while it was pending (a box remounted) settles it too. */
const deliveries = new WeakMap<Sent, Promise<boolean>>();

const composers = ViewPlugin.define((view) => new ComposerView(view), { name: "composers" });

export const composerViewOf = (view: EditorView): ComposerView | null => composers.get(view);

/** Each view's `ComposerView` hears what its view applies. */
export const composerListener = transactionListener.of((update) => composerViewOf(update.view)?.heard(update));

/** The files of the tray of the box in `view`, with their previews: a store to subscribe to; null without a composer. */
export const attachmentFilesOf = (view: EditorView): AttachmentFiles | null => composerViewOf(view)?.files ?? null;

/** How far each upload in the tray of the box in `view` has got: a store to subscribe to; null without a composer. */
export const uploadProgressOf = (view: EditorView): UploadProgress | null => composerViewOf(view)?.progress ?? null;

/** Each attachment's file, as it was attached, for the view to take even from a state it is handed whole. */
const attachedFiles = new WeakMap<Attachment, { file: File; text: string | undefined }>();

/** The tray after `tr`: emptied by a send, given back by one that failed, and changed by its own effects, in order. */
function trayAfter(tr: Transaction, tray: readonly Attachment[], sent: boolean): readonly Attachment[] {
  let next = sent ? none : tray;
  for (const effect of effectsIn(tr)) {
    if (effect.is(settled)) {
      if (effect.value && !next.length) next = effect.value.attachments;
    } else if (effect.is(attached)) {
      const added = effect.value.map(({ id, file, text }): Attachment => {
        const attachment: Attachment = { id, name: file.name, size: file.size, type: file.type, status: "uploading", src: null, pasted: text !== undefined };
        attachedFiles.set(attachment, { file, text });
        return attachment;
      });
      next = [...next, ...added];
    } else if (effect.is(detached)) {
      const gone = effect.value;
      next = next.filter((a) => a.id !== gone);
    } else if (effect.is(uploaded)) {
      const news = effect.value;
      next = next.map((a) => {
        if (a.id !== news.id) return a;
        const updated = { ...a, ...news };
        // The file goes with the attachment that now stands for it.
        const held = attachedFiles.get(a);
        if (held) attachedFiles.set(updated, held);
        return updated;
      });
    }
  }
  return next;
}

/** How many messages sent the box keeps to recall. */
const HISTORY = 100;

export function composerPlugin(attachments: boolean) {
  return new Plugin<PluginState>({
    key,
    state: {
      init: () => ({
        pending: null,
        attachments: attachments ? none : null,
        history: [],
        recalled: null,
      }),
      apply(tr, value, before) {
        const { editing } = configOf(before);
        let { pending, history } = value;
        // A message recalled stays one only until it is changed.
        let recalled = tr.docChanged ? null : value.recalled;
        let sent = false;
        for (const effect of effectsIn(tr)) {
          if (effect.is(sending)) {
            pending = effect.value;
            sent = true;
            if (!editing) history = [...history.slice(1 - HISTORY), effect.value.doc];
          } else if (effect.is(settled)) pending = null;
          else if (effect.is(recalling)) recalled = effect.value;
        }
        const tray = value.attachments && trayAfter(tr, value.attachments, sent && !editing);
        if (pending === value.pending && tray === value.attachments && history === value.history && recalled === value.recalled) return value;
        return { pending, attachments: tray, history, recalled };
      },
    },
    view: composers.view,
  });
}

/** The store behind `UploadProgress`, which the plugin view writes as uploads report. */
export class ProgressStore implements UploadProgress {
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

/*
 * What the box calls lives with its view, not in its state: the app connects it as it shows the box
 * (`Composer.Root`), and a handler read when it is needed is never a stale one.
 */
const noHandlers: ComposerHandlers = {};
export const handlersOf = (view: EditorView | undefined): ComposerHandlers => (view && composerViewOf(view)?.handlers) || noHandlers;

/**
 * Give the box in `view` what it calls: `onSend`, `onRefused`, `onCancel`, `onEditLast`, `onFiles` and `upload`.
 * `Composer.Root` does this from its props; call it yourself for a box without React. Each handler is
 * read when it is needed, so a getter keeps one live. Returns the disconnect.
 */
export function connectComposer(view: EditorView, handlers: ComposerHandlers): () => void {
  const composer = composerViewOf(view);
  if (!composer) return () => {};
  composer.handlers = handlers;
  composer.resume();
  return () => {
    if (composer.handlers === handlers) composer.handlers = null;
  };
}

/**
 * Whether the message can go now: there is something to send, every file has uploaded, nothing is
 * pending, the editor can edit, and none of the `composer.sendRule` holds it back. What a Send button's
 * `disabled` reads; `composer.send` sends.
 */
export const isSendable = (state: EditorState): boolean => ready(state) && refusalOf(state) === null;

/**
 * Send the message: `onSend` gets it, and the box and its tray empty (or, editing, keep it until the
 * save lands). Applies when there is something to send, every file has uploaded, nothing is pending,
 * the editor can edit, and none of the `composer.sendRule` holds it back.
 */
const send: Command = (state, dispatch) => {
  const value = key.getState(state);
  if (!value || !isSendable(state)) return false;
  if (dispatch) {
    const tr = StateEffect.add(state.tr, sending.of({ doc: state.doc, attachments: value.attachments ?? none }));
    // Undo brings a sent message back, as it would any deleted text: the whole of it, as its own
    // step, not with the typing just before.
    dispatch(configOf(state).editing ? ui(tr) : history.isolate(tr).delete(0, state.doc.content.size));
  }
  return true;
};

/** Refuse the send: `onRefused` hears why. Applies when a rule holds back a message that would otherwise go. */
const refuse: Command = (state, dispatch) => {
  const reason = sendRefusalOf(state);
  if (reason === null) return false;
  dispatch?.(ui(StateEffect.add(state.tr, refused.of(reason))));
  return true;
};

/** Stop the reply coming in: `onStop`. Applies only while one streams (`composer.settings`'s `streaming`). */
const stop: Command = (state, dispatch) => {
  if (!key.getState(state) || !configOf(state).streaming) return false;
  dispatch?.(ui(StateEffect.add(state.tr, stopped.of(null))));
  return true;
};

/** Leave the edit without saving: `onCancel`. Applies only while editing. */
const cancel: Command = (state, dispatch) => {
  if (!key.getState(state) || !configOf(state).editing) return false;
  dispatch?.(ui(StateEffect.add(state.tr, cancelled.of(null))));
  return true;
};

/** Open your last message to edit: `onEditLast`. Applies in an empty box, not itself editing, whose app has an `onEditLast`. */
const editLast: Command = (state, dispatch, view) => {
  const value = key.getState(state);
  if (!value || !handlersOf(view).onEditLast || configOf(state).editing || value.pending || !isComposerEmpty(state)) return false;
  dispatch?.(ui(StateEffect.add(state.tr, editingLast.of(null))));
  return true;
};

const attach =
  (files: readonly Attaching[]): Command =>
  (state, dispatch) => {
    if (!key.getState(state)?.attachments || !files.length || !mode.isEditable(state)) return false;
    dispatch?.(ui(StateEffect.add(state.tr, attached.of(files.map((file) => ({ id: randomId(), ...file }))))));
    return true;
  };

/** Show message `index` of the box's history, or with null nothing, the caret at the end: a recall. */
const recall =
  (index: number | null): Command =>
  (state, dispatch) => {
    const sent = index === null ? null : key.getState(state)?.history[index];
    if (dispatch) {
      const tr = sent ? state.tr.replaceWith(0, state.doc.content.size, sent.content) : state.tr.delete(0, state.doc.content.size);
      dispatch(StateEffect.add(tr.setSelection(Selection.atEnd(tr.doc)), recalling.of(index)).scrollIntoView());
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
  return value && !configOf(state).editing && !value.pending && !attachmentsOf(state).length && mode.isEditable(state) ? value : null;
}

/**
 * Bring back the message sent before the one the box shows: from an empty box, the last one sent;
 * from a message recalled and unchanged, on its first line, the one before it.
 */
const recallPrevious: Command = (state, dispatch, view) => {
  const value = recallable(state);
  if (!value) return false;
  const at = value.recalled ?? (isComposerEmpty(state) ? value.history.length : 0);
  if (at === 0 || (value.recalled !== null && !atEdge(state, view, "up"))) return false;
  return recall(at - 1)(state, dispatch);
};

/** From a message recalled and unchanged, on its last line, the one sent after it, or after the newest an empty box. */
const recallNext: Command = (state, dispatch, view) => {
  const value = recallable(state);
  if (value?.recalled == null || !atEdge(state, view, "down")) return false;
  return recall(value.recalled + 1 < value.history.length ? value.recalled + 1 : null)(state, dispatch);
};

/**
 * Put files in the tray, after those there: each uploads as it goes in, through the app's `upload`.
 * Not an edit. Applies with `composer`'s `attachments`, in a box that can edit.
 */
export const addAttachments = (files: Iterable<File>): Command => attach([...files].map((file) => ({ file })));

/** The file pasted text goes in as, made in the editor's window. */
const pastedFile = (text: string, view: EditorView): File | null => {
  const win = view.dom.ownerDocument.defaultView;
  return win && new win.File([text], "Pasted text.txt", { type: "text/plain" });
};

/** Put text in the tray as a file, `Pasted text.txt`, as `pasteAsAttachment` does a long paste. Needs the view. */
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
export const convertAttachmentToText =
  (id: string): Command =>
  (state, dispatch, view) => {
    const text = view && attachmentsOf(state).some((a) => a.id === id) ? attachmentFilesOf(view)?.get(id)?.text : null;
    if (text == null || !state.schema.nodes.paragraph || !mode.isEditable(state)) return false;
    if (dispatch) {
      const put = isInCode(state.selection.$from)
        ? state.tr.insertText(text.replace(/\r\n?/g, "\n"))
        : state.tr.replaceSelection(textSlice(state.schema, text));
      const tr = skipHistory(StateEffect.add(put, detached.of(id)));
      dispatch(tr.scrollIntoView());
    }
    return true;
  };

/** Take a file out of the tray, stopping its upload. */
export const removeAttachment =
  (id: string): Command =>
  (state, dispatch) => {
    if (!attachmentsOf(state).some((a) => a.id === id)) return false;
    dispatch?.(ui(StateEffect.add(state.tr, detached.of(id))));
    return true;
  };

/** Upload again a file whose upload failed. */
export const retryAttachment =
  (id: string): Command =>
  (state, dispatch) => {
    if (!attachmentsOf(state).some((a) => a.id === id && a.status === "failed")) return false;
    dispatch?.(ui(StateEffect.add(state.tr, uploaded.of({ id, status: "uploading" }))));
    return true;
  };

/** The caret at the very start of the text, with files in the tray: an arrow back from there goes into it. */
const intoTray: Command = (state, dispatch) => {
  const { selection, doc } = state;
  if (!attachmentsOf(state).length || !selection.empty || selection.from !== Selection.atStart(doc).from) return false;
  dispatch?.(ui(StateEffect.add(state.tr, trayFocusRequested.of(null))));
  return true;
};

/*
 * The box's keys, as named commands bound at high priority: above the text's Enter, Escape and
 * arrows, below an open menu's.
 */

export const sendMessage = Command.define({
  name: "sendMessage",
  keys: ["Enter", "Mod-Enter"],
  prec: Prec.high,
  // No IME check here: `composingKeymap` never hands this command a key while an IME composes, and
  // the Send button should send the word the IME holds.
  fallback: (state, dispatch) => send(state, dispatch) || refuse(state, dispatch) || !!key.getState(state),
});

export const newLine = Command.define({ name: "newLine", keys: ["Shift-Enter"], prec: Prec.high, fallback: enter });

export const cancelEdit = Command.define({ name: "cancelEdit", keys: ["Escape"], prec: Prec.high, fallback: cancel });

export const stopReply = Command.define({ name: "stopReply", keys: ["Escape"], prec: Prec.high, fallback: stop });

export const editLastMessage = Command.define({ name: "editLastMessage", keys: ["ArrowUp"], prec: Prec.high, fallback: editLast });

export const recallPreviousMessage = Command.define({ name: "recallPreviousMessage", keys: ["ArrowUp"], prec: Prec.high, fallback: recallPrevious });
export const recallNextMessage = Command.define({ name: "recallNextMessage", keys: ["ArrowDown"], prec: Prec.high, fallback: recallNext });

export const focusAttachments = Command.define({ name: "focusAttachments", keys: ["ArrowUp"], prec: Prec.high, fallback: intoTray });

/**
 * The arrow pointing back along the line, ← or in right-to-left text →, runs `composer.focusAttachments`
 * while ↑ does: rebinding the command takes the arrow with it.
 */
const backInto =
  (dir: "left" | "right"): Command =>
  (state, dispatch, view) =>
    !arrowIsForward(view, dir, state.selection.head) && Command.keysOf(state, focusAttachments).includes("ArrowUp") && focusAttachments(state, dispatch, view);

/** ← (→ in right-to-left text) at the start of the text goes into the tray, as ↑ does. */
export const trayArrows: Extension = Prec.high(keymap.of({ ArrowLeft: backInto("left"), ArrowRight: backInto("right") }));

/*
 * Key behaviours, each binding one of the box's commands; with none, Enter sends, Shift+Enter
 * starts a line and Escape cancels an edit.
 */

export const sendOnEnter = (): Extension => sendMessage.keys(["Enter", "Mod-Enter"]);

export const sendOnModEnter = (): Extension => sendMessage.keys(["Mod-Enter"]);

export const newLineOnShiftEnter = (): Extension => newLine.keys(["Shift-Enter"]);

export const newLineOnEnter = (): Extension => newLine.keys(["Enter", "Shift-Enter"]);

export const cancelOnEscape = (): Extension => cancelEdit.keys(["Escape"]);

export const recallOnArrows = (): Extension => union(recallPreviousMessage.keys(["ArrowUp"]), recallNextMessage.keys(["ArrowDown"]));

export const editLastOnArrowUp = (): Extension => editLastMessage.keys(["ArrowUp"]);

export const continueListOnSend = (): Extension => union(sendMessage.keyHandler.of(list.continueOrExit), newLine.handler.of(list.continueOrExit));

/** Options for `pasteAsAttachment`. */
export interface PasteAsAttachmentOptions {
  /**
   * How long pasted text must be to go to the tray, in characters: 5,000 by default, about where
   * chat boxes that do this switch (between 4,000 and 10,000).
   */
  minLength?: number | undefined;
}

export function pasteAsAttachment({ minLength = 5000 }: PasteAsAttachmentOptions = {}): Extension {
  // Before the text's own paste handling (Markdown, code from an editor, at high priority), which would
  // take it inline, whatever order the extensions come in.
  return Prec.highest(
    plugin.of(
      new Plugin({
        props: {
          handlePaste(view, event, slice) {
            const data = event.clipboardData;
            const table = !view.state.schema.nodes.table && /<table[\s>]/i.test(data?.getData("text/html") ?? "");
            const text = table ? slice.content.textBetween(0, slice.content.size, "\n", leafText) : (data?.getData("text/plain") ?? "");
            if (text.length < minLength || !mode.isEditable(view.state)) return false;
            const { onFiles } = handlersOf(view);
            if (!onFiles) return attachText(text)(view.state, view.dispatch, view);
            const file = pastedFile(text, view);
            if (file) onFiles([file]);
            return !!file;
          },
        },
      }),
    ),
  );
}
