import { Compartment, Effect, Facet, facetValue, type Filled, mode } from "@editor-components/core";
import { textOf } from "@editor-components/core/serialize";
import { skipHistory } from "@editor-components/core/internal";

import type { Node } from "prosemirror-model";
import { type EditorState, PluginKey, type Transaction } from "prosemirror-state";
import type { Attachment, ComposerConfig, ComposerState, SendRule } from "./types";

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
export const sending = Effect.define<Sent>({ name: "sending" });
/** Its `onSend` settled; with the message, when it failed and comes back. */
export const settled = Effect.define<Sent | null>({ name: "settled" });
/** Leave without saving: an event, which `onCancel` hears. */
export const cancelled = Effect.define<null>({ name: "cancelled" });
/** Open the last message sent, to edit: an event, which `onEditLast` hears. */
export const editingLast = Effect.define<null>({ name: "editingLast" });
/** Stop the reply coming in: an event, which `onStop` hears. */
export const stopped = Effect.define<null>({ name: "stopped" });
/** A send was refused, for this reason: an event, which `onRefused` hears. */
export const refused = Effect.define<string>({ name: "refused" });
/** The box shows this message of its history again, or, null, is empty again after the newest. */
export const recalling = Effect.define<number | null>({ name: "recalling" });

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
 * editor runs: `view.dispatch(Effect.add(view.state.tr, settings.reconfigure(composerConfig.of({ streaming: true }))))`,
 * which is not an edit. `Composer.Root` sets them from its props, above both.
 */
export const composerConfig = Facet.define<ComposerConfig, Filled<ComposerConfig>>({
  name: "composerConfig",
  // `Composer.Root`'s props, and an app's own compartment, set what `composer`'s options set too: the higher wins.
  combine: (inputs) =>
    Facet.combineConfig(inputs, { editing: false, placeholder: null, streaming: false }, { editing: first, placeholder: first, streaming: first }),
});

/** The settings `Composer.Root` swaps in from its props, ahead of `composer`'s own. */
export const rootSettings = Compartment.define("composer-root");

/** What the box is shown as in `state`. */
export const configOf = (state: EditorState): Filled<ComposerConfig> => facetValue(state, composerConfig);

/**
 * The tray was asked to take focus (`composer.focusAttachments`, ← or ↑ from the start of the text): an event,
 * not state. `Composer.Attachments` hears it and focuses its last file; a tray of your own listens
 * with `useEffectListener(composer.trayFocusRequested, …)`.
 */
export const trayFocusRequested = Effect.define<null>({ name: "trayFocusRequested" });
/** A file going into the tray: with its text when it is text pasted. */
export interface Attaching {
  file: File;
  text?: string | undefined;
}
/** Files into the tray, each with its new id. The files go to the view; the state keeps what describes them. */
export const attached = Effect.define<readonly (Attaching & { id: string })[]>({ name: "attached" });
/** A file out of it. */
export const detached = Effect.define<string>({ name: "detached" });
/** An upload's news: that it is in (with its `src`), that it failed, or that it starts again. */
export const uploaded = Effect.define<{ id: string } & Partial<Pick<Attachment, "status" | "src">>>({ name: "uploaded" });

/** A transaction that only changes the box's own state: not an edit, so not an undo step. */
export const ui = (tr: Transaction) => skipHistory(tr);

export const none: readonly Attachment[] = [];

/** The composer's state, or null in an editor without `composer`. */
export function composerOf(state: EditorState): ComposerState | null {
  const value = key.getState(state);
  if (!value) return null;
  const { pending, attachments } = value;
  return { pending: !!pending, attachments: attachments ?? none, ...configOf(state) };
}

/** Whether the box takes files: `composer`'s `attachments`. */
export const takesFiles = (state: EditorState): boolean => !!key.getState(state)?.attachments;

export const attachmentsOf = (state: EditorState): readonly Attachment[] => key.getState(state)?.attachments ?? none;

/** The text that would be sent: mentions as their text, trimmed. */
export const messageText = (doc: Node) => textOf(doc, "\n").trim();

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
  for (const rule of facetValue(state, sendRule)) {
    const reason = rule(state);
    if (reason) return reason;
  }
  return null;
}
