import { addEffects, effectOf, hasEffect } from "@editor-components/core";
import type { MediaUploadProgress } from "@editor-components/media";
import { type EditorState, Plugin, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";
import { handlersOf } from "./handlers";
import { progressOf } from "./progress";
import { attached, attachmentsOf, configured, detached, key, none, type PluginState, type Sent, sending, settled, textOf, ui, uploaded } from "./state";
import type { Attachment } from "./types";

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

  /** How far the uploads have got: the store beside the view, the same for its life. */
  private get progress() {
    return progressOf(this.view);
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
