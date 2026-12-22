import { Effect, transactionListener, type TransactionUpdate, ViewPlugin } from "@editor-components/core";
import { effectsIn } from "@editor-components/core/internal";
import type { MediaUploadProgress } from "@editor-components/media";
import { Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { FileStore } from "./files";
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
} from "./state";
import type { Attachment, AttachmentFiles, ComposerHandlers, SentAttachment, UploadProgress } from "./types";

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
      view.dispatch(ui(Effect.add(view.state.tr, uploaded.of({ id, ...news }))));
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
    const message = { text: messageText(doc), doc, attachments };
    const outcome = Promise.resolve()
      .then(() => this.handlers?.onSend?.(message))
      .then(
        () => false,
        () => true,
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
    const tr = ui(Effect.add(view.state.tr, settled.of(back ? sent : null)));
    if (back) tr.replaceWith(0, view.state.doc.content.size, sent.doc.content);
    view.dispatch(tr);
  }
}

/** How each send ended, whether it failed: a view mounted on the state while it was pending (a box remounted) settles it too. */
const deliveries = new WeakMap<Sent, Promise<boolean>>();

const composers = ViewPlugin.define("composers", (view) => new ComposerView(view));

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
