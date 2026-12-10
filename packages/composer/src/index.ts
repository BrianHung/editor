import { openCompletion } from "@editor-components/autocomplete";
import {
  addEffects,
  defineEffect,
  defineFileDropHandler,
  defineFilePasteHandler,
  defineKeymap,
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
import { definePlaceholder } from "@editor-components/extensions/placeholder";
import type { Node } from "prosemirror-model";
import { type Command, type EditorState, Plugin, PluginKey, type Transaction } from "prosemirror-state";
import type { EditorView } from "prosemirror-view";

/** Which key sends: Enter (Shift+Enter is then a page's Enter), or ⌘Enter (Ctrl+Enter), leaving Enter to the text. */
export type SendKey = "enter" | "mod-enter";

/** What `onSend` is given. */
export interface Message {
  /** The text: a mention as its text, blocks and line breaks as newlines, trimmed. */
  text: string;
  /** The document, for showing the message with its marks and mentions. */
  doc: Node;
}

/** Options for `defineComposer`. */
export interface ComposerOptions {
  /** Which key sends. Default `"enter"`; ⌘Enter sends too. */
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
  /** Shown while the box is empty, and its `aria-placeholder`. */
  placeholder?: string;
  /** Takes files pasted or dropped in the box: attach them. Return false to leave them to the editor. */
  onFiles?: (files: File[]) => boolean | undefined;
}

/** What `composerOf` reads. */
export interface ComposerState {
  /** Sent, and its `onSend` hasn't settled. */
  pending: boolean;
  /** How many files the message has besides its text: `setAttachments`'. */
  attachments: number;
  /** Editing a message already sent (`ComposerOptions.editing`). */
  editing: boolean;
}

interface PluginState {
  /** The document sent, while its `onSend` is unsettled. */
  pending: Node | null;
  attachments: number;
  editing: boolean;
  /** How many times `cancel()` ran: the view calls `onCancel` as it goes up. */
  cancels: number;
}

const key = new PluginKey<PluginState>("composer");

/** The message going out: the document that was sent. */
const sending = defineEffect<Node>();
/** Its `onSend` settled. */
const settled = defineEffect<null>();
/** Leave without saving. */
const cancelled = defineEffect<null>();
const attach = defineEffect<number>();

/** A transaction that only changes the box's own state: not an edit, so not an undo step. */
const ui = (tr: Transaction) => tr.setMeta("addToHistory", false);

/** The composer's state, or null in an editor without `defineComposer`. */
export function composerOf(state: EditorState): ComposerState | null {
  const value = key.getState(state);
  return value ? { pending: !!value.pending, attachments: value.attachments, editing: value.editing } : null;
}

/** The text that would be sent: mentions as their text, trimmed. */
const textOf = (doc: Node) => getText(doc, "\n").trim();

/** Whether there is nothing to send: no text (a mention counts) and no files attached. */
export function isEmpty(state: EditorState): boolean {
  return !textOf(state.doc) && !key.getState(state)?.attachments;
}

/** Whether a message was sent and its `onSend` hasn't settled. */
export const isPending = (state: EditorState): boolean => !!key.getState(state)?.pending;

/**
 * Send the message: `onSend` gets it, and the box empties (or, editing, keeps it until the save
 * lands). Applies when there is something to send, nothing is pending, and the editor can edit.
 */
export const send = (): Command => (state, dispatch) => {
  const value = key.getState(state);
  if (!value || value.pending || isEmpty(state) || !isEditable(state)) return false;
  if (dispatch) {
    const tr = addEffects(state.tr, sending.of(state.doc));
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

/**
 * Say how many files the message has besides its text, so it can be sent with no text. Not an edit:
 * the files are the app's, and only their count is the box's.
 */
export const setAttachments =
  (count: number): Command =>
  (state, dispatch) => {
    const value = key.getState(state);
    if (!value) return false;
    if (value.attachments !== count) dispatch?.(ui(addEffects(state.tr, attach.of(count))));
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
 * is applied: commands stay free of side effects, and a dry run (no `dispatch`) calls nothing.
 */
class ComposerView {
  constructor(
    private readonly view: EditorView,
    private readonly options: ComposerOptions,
  ) {}

  update(view: EditorView, prev: EditorState) {
    const now = key.getState(view.state);
    const before = key.getState(prev);
    if (!now || !before) return;
    if (now.pending && now.pending !== before.pending) this.deliver(now.pending);
    if (now.cancels !== before.cancels) this.options.onCancel?.();
  }

  /** A plain value settles at once; a promise when it does. A failed message comes back into an empty box. */
  private deliver(doc: Node) {
    const sent = this.options.onSend?.({ text: textOf(doc), doc });
    const settle = (failed: boolean) => {
      const { view } = this;
      if (view.isDestroyed || key.getState(view.state)?.pending !== doc) return;
      const tr = ui(addEffects(view.state.tr, settled.of(null)));
      if (failed && !key.getState(view.state)?.editing && !textOf(view.state.doc)) tr.replaceWith(0, view.state.doc.content.size, doc.content);
      view.dispatch(tr);
    };
    Promise.resolve(sent).then(
      () => settle(false),
      () => settle(true),
    );
  }
}

function composerPlugin(options: ComposerOptions) {
  return new Plugin<PluginState>({
    key,
    state: {
      init: () => ({ pending: null, attachments: 0, editing: !!options.editing, cancels: 0 }),
      apply(tr, value) {
        const pending = effectOf(tr, sending) ?? (hasEffect(tr, settled) ? null : value.pending);
        const attachments = effectOf(tr, attach) ?? value.attachments;
        const cancels = value.cancels + (hasEffect(tr, cancelled) ? 1 : 0);
        if (pending === value.pending && attachments === value.attachments && cancels === value.cancels) return value;
        return { ...value, pending, attachments, cancels };
      },
    },
    view: (view) => new ComposerView(view, options),
  });
}

/** The key that sends runs `send()`; with nothing to send it still does nothing else, as in every chat box. */
const sendOrStay: Command = (state, dispatch) => send()(state, dispatch) || !!key.getState(state);

/**
 * A message box's behaviour, for any schema: the key that sends (`sendKey`), a pending send while
 * `onSend`'s promise settles, an edit mode whose Escape cancels, the placeholder, and files pasted or
 * dropped going to `onFiles`. Menus (`@`, `/`, `:`) take Enter and Escape first: they bind them at a
 * higher priority. Read `composerOf`, `isEmpty` and `isPending`; run `send()`, `cancel()`,
 * `setAttachments(count)`, and `openSlashMenu()` and the like for a button that opens a menu.
 */
export function defineComposer(options: ComposerOptions = {}): Extension {
  const { sendKey = "enter", editing, placeholder, onFiles } = options;
  const keys: Record<string, Command> =
    // Shift+Enter is what Enter is in a page: the next list item, a new line in code, else a new paragraph.
    sendKey === "enter" ? { Enter: sendOrStay, "Mod-Enter": sendOrStay, "Shift-Enter": enter } : { "Mod-Enter": sendOrStay };
  if (editing) keys.Escape = cancel();
  const files = onFiles && ((files: File[]) => onFiles(files) !== false);
  return union(
    definePlugin(composerPlugin(options)),
    withPriority(defineKeymap(keys), Priority.high),
    placeholder ? definePlaceholder({ text: placeholder, strategy: "doc" }) : union(),
    files
      ? union(
          defineFilePasteHandler((paste) => files(paste.files)),
          defineFileDropHandler((drop) => files(drop.files)),
        )
      : union(),
  );
}
