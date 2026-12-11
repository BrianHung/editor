import { addEffects, effectsIn, effectsOf, type TransactionUpdate, transactionListeners } from "@editor-components/core";
import type { MediaUploadProgress } from "@editor-components/media";
import { Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { filesOf } from "./files";
import { handlersOf } from "./handlers";
import { progressOf } from "./progress";
import { attached, attachmentsOf, configured, detached, key, none, type PluginState, type Sent, sending, settled, textOf, ui, uploaded } from "./state";
import type { Attachment, SentAttachment } from "./types";

/**
 * Calls `onSend` for each message that goes out, after the transaction that sent it is applied:
 * commands stay free of side effects, and a dry run (no `dispatch`) calls nothing. Keeps the tray's
 * files and runs their uploads: one for each file that is `uploading`, stopped when the file leaves.
 * Every handler is the one connected to the view at the time. It hears each dispatch, in order
 * (`heard`), as the files come in on the transactions that attach them.
 */
class ComposerView {
  /** Each upload running, by its file's id. */
  private readonly running = new Map<string, AbortController>();

  constructor(private readonly view: EditorView) {
    views.set(view, this);
  }

  private get handlers() {
    return handlersOf(this.view);
  }

  private get files() {
    return filesOf(this.view);
  }

  heard({ transactions, startState, state }: TransactionUpdate) {
    for (const tr of transactions) for (const added of effectsOf(tr, attached)) for (const { id, file } of added) this.files.add(id, file);
    const now = key.getState(state);
    const before = key.getState(startState);
    if (!now || !before) return;
    if (now.pending && now.pending !== before.pending) this.deliver(now.pending);
    if (now.attachments !== before.attachments || now.pending !== before.pending) this.sync(before, now);
  }

  destroy() {
    views.delete(this.view);
    for (const controller of this.running.values()) controller.abort();
    this.running.clear();
    const sent = new Set(key.getState(this.view.state)?.pending?.attachments.map((a) => a.id));
    for (const id of this.files.ids()) this.files.delete(id, !sent.has(id));
  }

  /** How far the uploads have got: the store beside the view, the same for its life. */
  private get progress() {
    return progressOf(this.view);
  }

  /**
   * Start the uploads the tray wants and stop those it no longer has. A file is kept while it is in
   * the tray or in a message being sent; one let go after its message went out leaves its preview
   * to the app.
   */
  private sync(before: PluginState, now: PluginState) {
    const tray = now.attachments ?? none;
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
    const { upload } = this.handlers;
    const report = (news: Omit<Parameters<typeof uploaded.of>[0], "id">) => {
      const { view } = this;
      if (view.isDestroyed || !attachmentsOf(view.state).some((a) => a.id === id)) return;
      view.dispatch(ui(addEffects(view.state.tr, uploaded.of({ id, ...news }))));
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

const views = new WeakMap<EditorView, ComposerView>();

/** Each view's `ComposerView` hears what its view applies. */
export const composerListener = transactionListeners.of((update) => views.get(update.view)?.heard(update));

/** The tray after `tr`: emptied by a send, given back by one that failed, and changed by its own effects, in order. */
function trayAfter(tr: Transaction, tray: readonly Attachment[], sent: boolean): readonly Attachment[] {
  let next = sent ? none : tray;
  for (const effect of effectsIn(tr)) {
    if (effect.is(settled)) {
      if (effect.value && !next.length) next = effect.value.attachments;
    } else if (effect.is(attached)) {
      const added = effect.value.map(({ id, file }): Attachment => ({ id, name: file.name, size: file.size, type: file.type, status: "uploading", src: null }));
      next = [...next, ...added];
    } else if (effect.is(detached)) {
      const gone = effect.value;
      next = next.filter((a) => a.id !== gone);
    } else if (effect.is(uploaded)) {
      const news = effect.value;
      next = next.map((a) => (a.id === news.id ? { ...a, ...news } : a));
    }
  }
  return next;
}

export function composerPlugin(attachments: boolean) {
  return new Plugin<PluginState>({
    key,
    state: {
      init: () => ({
        pending: null,
        attachments: attachments ? none : null,
        editing: false,
        placeholder: null,
      }),
      apply(tr, value) {
        let { pending, editing, placeholder } = value;
        let sent = false;
        for (const effect of effectsIn(tr)) {
          if (effect.is(sending)) {
            pending = effect.value;
            sent = true;
          } else if (effect.is(settled)) pending = null;
          else if (effect.is(configured)) {
            editing = effect.value.editing ?? editing;
            if (effect.value.placeholder !== undefined) placeholder = effect.value.placeholder;
          }
        }
        const tray = value.attachments && trayAfter(tr, value.attachments, sent && !value.editing);
        if (pending === value.pending && tray === value.attachments && editing === value.editing && placeholder === value.placeholder) return value;
        return { ...value, pending, attachments: tray, editing, placeholder };
      },
    },
    view: (view) => new ComposerView(view),
  });
}
